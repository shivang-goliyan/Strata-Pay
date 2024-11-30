import { Test } from '@nestjs/testing';
import { HttpStatus } from '@nestjs/common';
import { StripeWebhookController } from '../stripe-webhook.controller';
import { StripeService } from '../stripe.service';
import { PrismaService } from '../../prisma/prisma.service';

function mockPrisma() {
  return {
    processedStripeEvent: {
      findUnique: jest.fn(),
      create: jest.fn(),
    },
    tenant: {
      findUnique: jest.fn(),
    },
    subscription: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    invoice: {
      upsert: jest.fn(),
    },
    $transaction: jest.fn().mockImplementation(async (fn: any) => {
      const tx = {
        $executeRaw: jest.fn(),
        subscription: {
          findUnique: jest.fn(),
          update: jest.fn(),
        },
        invoice: {
          upsert: jest.fn(),
        },
      };
      return fn(tx);
    }),
  };
}

function mockRedis() {
  return {
    get: jest.fn().mockResolvedValue(null),
    set: jest.fn().mockResolvedValue('OK'),
  };
}

function mockStripe() {
  return {
    constructEvent: jest.fn(),
  };
}

function fakeRequest(body: any = {}) {
  return {
    headers: { 'stripe-signature': 'sig_test' },
    rawBody: Buffer.from(JSON.stringify(body)),
  };
}

describe('StripeWebhookController', () => {
  let controller: StripeWebhookController;
  let prisma: ReturnType<typeof mockPrisma>;
  let redis: ReturnType<typeof mockRedis>;
  let stripe: ReturnType<typeof mockStripe>;

  beforeEach(async () => {
    prisma = mockPrisma();
    redis = mockRedis();
    stripe = mockStripe();

    const mod = await Test.createTestingModule({
      controllers: [StripeWebhookController],
      providers: [
        { provide: PrismaService, useValue: prisma },
        { provide: StripeService, useValue: stripe },
        { provide: 'BILLING_REDIS', useValue: redis },
      ],
    }).compile();
    controller = mod.get(StripeWebhookController);
  });

  it('deduplicates Stripe events', async () => {
    // First call: not in cache, not in DB
    stripe.constructEvent.mockReturnValue({
      id: 'evt_123',
      type: 'invoice.paid',
      data: { object: { id: 'inv_1', customer: 'cus_1', amount_paid: 2900, subscription: null } },
    });

    prisma.tenant.findUnique.mockResolvedValue({ id: 'tenant-1' });

    const req = fakeRequest();
    await controller.handleWebhook(req as any);

    // Second call: event already in Redis
    redis.get.mockResolvedValue('1');
    const result = await controller.handleWebhook(req as any);

    expect(result).toEqual({ received: true, deduplicated: true });
  });

  it('deduplicates via DB fallback', async () => {
    stripe.constructEvent.mockReturnValue({
      id: 'evt_456',
      type: 'invoice.paid',
      data: { object: {} },
    });

    redis.get.mockResolvedValue(null);
    prisma.processedStripeEvent.findUnique.mockResolvedValue({
      id: 'evt_456',
      eventType: 'invoice.paid',
    });

    const result = await controller.handleWebhook(fakeRequest() as any);

    expect(result).toEqual({ received: true, deduplicated: true });
    // Should backfill Redis cache
    expect(redis.set).toHaveBeenCalledWith('stripe_evt:evt_456', '1', 'EX', 86400);
  });

  it('rejects missing signature', async () => {
    const req = { headers: {}, rawBody: Buffer.from('{}') };

    await expect(controller.handleWebhook(req as any)).rejects.toMatchObject({
      status: HttpStatus.BAD_REQUEST,
    });
  });

  it('rejects invalid signature', async () => {
    stripe.constructEvent.mockImplementation(() => {
      throw new Error('bad sig');
    });

    await expect(
      controller.handleWebhook(fakeRequest() as any),
    ).rejects.toMatchObject({
      status: HttpStatus.BAD_REQUEST,
    });
  });

  it('processes subscription.deleted', async () => {
    stripe.constructEvent.mockReturnValue({
      id: 'evt_del',
      type: 'customer.subscription.deleted',
      data: { object: { id: 'sub_stripe_1' } },
    });

    const txSub = { id: 'sub-1', tenantId: 'tenant-1' };
    prisma.$transaction.mockImplementation(async (fn: any) => {
      const tx = {
        $executeRaw: jest.fn(),
        subscription: {
          findUnique: jest.fn().mockResolvedValue(txSub),
          update: jest.fn(),
        },
        invoice: { upsert: jest.fn() },
      };
      return fn(tx);
    });

    const result = await controller.handleWebhook(fakeRequest() as any);
    expect(result).toEqual({ received: true });
    expect(prisma.processedStripeEvent.create).toHaveBeenCalledWith({
      data: { id: 'evt_del', eventType: 'customer.subscription.deleted' },
    });
  });
});
