import {
  Controller,
  Get,
  Post,
  Body,
  UseGuards,
  HttpStatus,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PlanChangeService } from './plan-change.service';
import { StripeService } from './stripe.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionGuard } from '../auth/permission.guard';
import { CurrentUser, RequirePermission } from '../auth/decorators';
import { PreviewPlanChangeDto } from './dto/preview-plan-change.dto';
import { ChangePlanDto } from './dto/change-plan.dto';
import { AppException } from '../common/exceptions/app.exception';

@Controller('plans')
export class PlanController {
  constructor(private prisma: PrismaService) {}

  @Get()
  async list() {
    return this.prisma.plan.findMany({
      where: { isActive: true },
      orderBy: { priceMonthly: 'asc' },
    });
  }
}

@Controller('subscriptions')
@UseGuards(JwtAuthGuard, PermissionGuard)
export class SubscriptionController {
  constructor(
    private prisma: PrismaService,
    private planChange: PlanChangeService,
  ) {}

  @Get('current')
  @RequirePermission('billing:read')
  async current(@CurrentUser() user: { tenantId: string }) {
    const sub = await this.prisma.$tenant.subscription.findFirst({
      where: { tenantId: user.tenantId, status: 'ACTIVE' },
      include: { plan: true },
    });
    if (!sub) {
      throw new AppException('No active subscription', 'NO_ACTIVE_SUB', HttpStatus.NOT_FOUND);
    }
    return sub;
  }

  @Post('preview')
  @RequirePermission('billing:read')
  async preview(
    @Body() dto: PreviewPlanChangeDto,
    @CurrentUser() user: { tenantId: string },
  ) {
    return this.planChange.preview(user.tenantId, dto.targetPlanId);
  }

  @Post('change')
  @RequirePermission('billing:write')
  async change(
    @Body() dto: ChangePlanDto,
    @CurrentUser() user: { id: string; tenantId: string },
  ) {
    return this.planChange.execute(user.tenantId, dto.targetPlanId, user.id);
  }
}

@Controller('invoices')
@UseGuards(JwtAuthGuard, PermissionGuard)
export class InvoiceController {
  constructor(
    private prisma: PrismaService,
    private stripe: StripeService,
  ) {}

  @Get()
  @RequirePermission('billing:read')
  async list(@CurrentUser() user: { tenantId: string }) {
    return this.prisma.$tenant.invoice.findMany({
      where: { tenantId: user.tenantId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }
}
