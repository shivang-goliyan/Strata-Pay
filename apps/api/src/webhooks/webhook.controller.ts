import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Body,
  UseGuards,
  HttpStatus,
  HttpCode,
} from '@nestjs/common';
import { randomBytes, createHmac } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionGuard } from '../auth/permission.guard';
import { CurrentUser, RequirePermission } from '../auth/decorators';
import { CreateWebhookDto } from './dto/create-webhook.dto';
import { AppException } from '../common/exceptions/app.exception';
import { WebhookDeliveryService } from './webhook-delivery.service';

@Controller('webhooks')
@UseGuards(JwtAuthGuard, PermissionGuard)
export class WebhookController {
  constructor(
    private prisma: PrismaService,
    private deliveryService: WebhookDeliveryService,
  ) {}

  @Post()
  @RequirePermission('webhook:write')
  async create(
    @Body() dto: CreateWebhookDto,
    @CurrentUser() user: { tenantId: string },
  ) {
    const secret = randomBytes(32).toString('hex');

    const endpoint = await this.prisma.$tenant.webhookEndpoint.create({
      data: {
        tenantId: user.tenantId,
        url: dto.url,
        events: dto.events,
        secret,
      },
    });

    return {
      id: endpoint.id,
      url: endpoint.url,
      events: endpoint.events,
      secret,
      createdAt: endpoint.createdAt,
    };
  }

  @Get()
  @RequirePermission('webhook:read')
  async list(@CurrentUser() user: { tenantId: string }) {
    return this.prisma.$tenant.webhookEndpoint.findMany({
      where: { tenantId: user.tenantId, isActive: true },
      select: {
        id: true,
        url: true,
        events: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  @Delete(':id')
  @RequirePermission('webhook:write')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('id') id: string,
    @CurrentUser() user: { tenantId: string },
  ) {
    const endpoint = await this.prisma.$tenant.webhookEndpoint.findFirst({
      where: { id, tenantId: user.tenantId },
    });
    if (!endpoint) {
      throw new AppException('Webhook not found', 'WEBHOOK_NOT_FOUND', HttpStatus.NOT_FOUND);
    }

    await this.prisma.$tenant.webhookEndpoint.update({
      where: { id },
      data: { isActive: false },
    });
  }

  @Get(':id/deliveries')
  @RequirePermission('webhook:read')
  async deliveries(
    @Param('id') id: string,
    @CurrentUser() user: { tenantId: string },
  ) {
    const endpoint = await this.prisma.$tenant.webhookEndpoint.findFirst({
      where: { id, tenantId: user.tenantId },
    });
    if (!endpoint) {
      throw new AppException('Webhook not found', 'WEBHOOK_NOT_FOUND', HttpStatus.NOT_FOUND);
    }

    return this.prisma.$tenant.webhookDelivery.findMany({
      where: { endpointId: id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  @Post(':id/deliveries/:did/retry')
  @RequirePermission('webhook:write')
  @HttpCode(HttpStatus.ACCEPTED)
  async retry(
    @Param('id') id: string,
    @Param('did') deliveryId: string,
    @CurrentUser() user: { tenantId: string },
  ) {
    const endpoint = await this.prisma.$tenant.webhookEndpoint.findFirst({
      where: { id, tenantId: user.tenantId },
    });
    if (!endpoint) {
      throw new AppException('Webhook not found', 'WEBHOOK_NOT_FOUND', HttpStatus.NOT_FOUND);
    }

    const delivery = await this.prisma.$tenant.webhookDelivery.findFirst({
      where: { id: deliveryId, endpointId: id },
    });
    if (!delivery) {
      throw new AppException('Delivery not found', 'DELIVERY_NOT_FOUND', HttpStatus.NOT_FOUND);
    }

    await this.prisma.$tenant.webhookDelivery.update({
      where: { id: deliveryId },
      data: { status: 'PENDING', nextRetryAt: null },
    });

    await this.deliveryService.queueDelivery(deliveryId);

    return { queued: true };
  }
}
