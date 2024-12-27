import { createHmac } from 'crypto';
import { WebhookDeliveryService } from '../webhook-delivery.service';

const mockQueue = {
  add: jest.fn().mockResolvedValue({}),
};

function mockPrisma() {
  return {
    webhookEndpoint: {
      findMany: jest.fn(),
    },
    webhookDelivery: {
      create: jest.fn().mockImplementation((args) => ({
        id: 'del-1',
        ...args.data,
        attempts: 0,
      })),
      findUnique: jest.fn(),
      update: jest.fn().mockResolvedValue({}),
    },
  };
}

describe('WebhookDeliveryService', () => {
  let service: WebhookDeliveryService;
  let prisma: ReturnType<typeof mockPrisma>;

  beforeEach(() => {
    prisma = mockPrisma();
    mockQueue.add.mockClear();
    service = new WebhookDeliveryService(prisma as any, mockQueue as any);
  });

  it('webhook delivers on event', async () => {
    prisma.webhookEndpoint.findMany.mockResolvedValue([
      { id: 'ep-1', tenantId: 't1', url: 'https://hook.test/cb', events: ['plan.changed'], secret: 'abc', isActive: true },
    ]);

    await service.dispatchEvent('t1', 'plan.changed', { planId: 'p1' });

    expect(prisma.webhookDelivery.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          endpointId: 'ep-1',
          event: 'plan.changed',
          status: 'PENDING',
        }),
      }),
    );
    expect(mockQueue.add).toHaveBeenCalled();
  });

  it('skips non-matching events', async () => {
    prisma.webhookEndpoint.findMany.mockResolvedValue([
      { id: 'ep-1', tenantId: 't1', url: 'https://hook.test/cb', events: ['invoice.paid'], secret: 'abc', isActive: true },
    ]);

    await service.dispatchEvent('t1', 'plan.changed', { planId: 'p1' });

    expect(prisma.webhookDelivery.create).not.toHaveBeenCalled();
  });

  it('webhook retries on failure', async () => {
    const endpoint = { id: 'ep-1', url: 'https://hook.test/cb', secret: 'sec' };
    prisma.webhookDelivery.findUnique.mockResolvedValue({
      id: 'del-1',
      event: 'plan.changed',
      payload: { planId: 'p1' },
      attempts: 0,
      endpoint,
    });

    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 500, text: () => Promise.resolve('err') });

    await service.deliver('del-1');

    expect(prisma.webhookDelivery.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'FAILED', attempts: 1 }),
      }),
    );
    expect(mockQueue.add).toHaveBeenCalledWith(
      'deliver',
      { deliveryId: 'del-1' },
      expect.objectContaining({ delay: 60000 }),
    );

    global.fetch = originalFetch;
  });

  it('webhook hits dead letter after 3', async () => {
    const endpoint = { id: 'ep-1', url: 'https://hook.test/cb', secret: 'sec' };
    prisma.webhookDelivery.findUnique.mockResolvedValue({
      id: 'del-1',
      event: 'plan.changed',
      payload: {},
      attempts: 2,
      endpoint,
    });

    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 502, text: () => Promise.resolve('bad gw') });

    await service.deliver('del-1');

    expect(prisma.webhookDelivery.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'DEAD_LETTER', attempts: 3 }),
      }),
    );

    global.fetch = originalFetch;
  });

  it('marks delivered on success', async () => {
    const endpoint = { id: 'ep-1', url: 'https://hook.test/cb', secret: 'mysecret' };
    prisma.webhookDelivery.findUnique.mockResolvedValue({
      id: 'del-1',
      event: 'plan.changed',
      payload: { x: 1 },
      attempts: 0,
      endpoint,
    });

    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200 });

    await service.deliver('del-1');

    expect(prisma.webhookDelivery.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'DELIVERED', httpStatus: 200 }),
      }),
    );

    global.fetch = originalFetch;
  });

  it('HMAC signature verifies', async () => {
    const secret = 'test-secret-key';
    const endpoint = { id: 'ep-1', url: 'https://hook.test/cb', secret };
    prisma.webhookDelivery.findUnique.mockResolvedValue({
      id: 'del-1',
      event: 'invoice.paid',
      payload: { amount: 100 },
      attempts: 0,
      endpoint,
    });

    let capturedHeaders: Record<string, string> = {};
    let capturedBody = '';

    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockImplementation((_url: string, opts: any) => {
      capturedHeaders = opts.headers;
      capturedBody = opts.body;
      return Promise.resolve({ ok: true, status: 200 });
    });

    await service.deliver('del-1');

    const sig = capturedHeaders['X-StrataPay-Signature'];
    expect(sig).toBeDefined();
    const expected = createHmac('sha256', secret).update(capturedBody).digest('hex');
    expect(sig).toBe(`sha256=${expected}`);

    global.fetch = originalFetch;
  });

  it('manual retry re-queues', async () => {
    await service.queueDelivery('del-retry');

    expect(mockQueue.add).toHaveBeenCalledWith(
      'deliver',
      { deliveryId: 'del-retry' },
      expect.objectContaining({ attempts: 1 }),
    );
  });
});
