import { Injectable, HttpStatus } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { TenantCacheService } from './tenant-cache.service';
import { AppException } from '../common/exceptions/app.exception';
import { CreateTenantDto } from './dto/create-tenant.dto';
import { ListTenantsDto } from './dto/list-tenants.dto';

@Injectable()
export class TenantService {
  constructor(
    private prisma: PrismaService,
    private cache: TenantCacheService,
    @InjectQueue('schema-migration') private migrationQueue: Queue,
  ) {}

  async list(query: ListTenantsDto) {
    const { page = 1, limit = 20, status, isolationMode, search } = query;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (status) where.status = status;
    if (isolationMode) where.isolationMode = isolationMode;
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { slug: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [tenants, total] = await Promise.all([
      this.prisma.tenant.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          _count: { select: { users: true, subscriptions: true } },
        },
      }),
      this.prisma.tenant.count({ where }),
    ]);

    return {
      data: tenants,
      meta: { page, limit, total, pages: Math.ceil(total / limit) },
    };
  }

  async findById(id: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id },
      include: {
        users: {
          select: {
            id: true,
            email: true,
            role: true,
            isActive: true,
            lastLoginAt: true,
          },
        },
        subscriptions: {
          include: { plan: true },
          where: { status: { not: 'CANCELED' } },
        },
        _count: {
          select: { apiKeys: true, webhookEndpoints: true, auditLogs: true },
        },
      },
    });

    if (!tenant) {
      throw new AppException('Tenant not found', 'NOT_FOUND', HttpStatus.NOT_FOUND);
    }
    return tenant;
  }

  async create(dto: CreateTenantDto) {
    const existing = await this.prisma.tenant.findUnique({
      where: { slug: dto.slug },
    });
    if (existing) {
      throw new AppException('Slug already taken', 'DUPLICATE_SLUG', HttpStatus.CONFLICT);
    }

    const passwordHash = await bcrypt.hash(dto.adminPassword, 10);
    const isolation = dto.isolationMode || 'SHARED';
    const schemaName = isolation === 'DEDICATED' ? `tenant_${dto.slug.replace(/-/g, '_')}` : null;

    const result = await this.prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          name: dto.name,
          slug: dto.slug,
          isolationMode: isolation,
          schemaName,
        },
      });

      const admin = await tx.user.create({
        data: {
          email: dto.adminEmail,
          passwordHash,
          tenantId: tenant.id,
          role: 'TENANT_ADMIN',
        },
      });

      return {
        tenant,
        admin: { id: admin.id, email: admin.email, role: admin.role },
      };
    });

    // TODO: create Stripe customer and link stripeCustomerId

    if (result.tenant.isolationMode === 'DEDICATED') {
      await this.migrationQueue.add('create-schema', {
        tenantId: result.tenant.id,
        schemaName: result.tenant.schemaName,
      });
    }

    return result;
  }

  async triggerIsolationUpgrade(tenantId: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
    });

    if (!tenant) {
      throw new AppException('Tenant not found', 'NOT_FOUND', HttpStatus.NOT_FOUND);
    }
    if (tenant.isolationMode === 'DEDICATED') {
      throw new AppException(
        'Already on dedicated isolation',
        'ALREADY_DEDICATED',
        HttpStatus.CONFLICT,
      );
    }

    const schemaName = `tenant_${tenant.slug.replace(/-/g, '_')}`;

    const job = await this.migrationQueue.add('isolation-upgrade', {
      tenantId,
      schemaName,
    });

    const settings = (tenant.settings as Record<string, any>) || {};
    await this.prisma.tenant.update({
      where: { id: tenantId },
      data: {
        settings: { ...settings, migrationJobId: job.id },
      },
    });

    return { jobId: job.id, status: 'queued' };
  }

  async getIsolationStatus(tenantId: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { isolationMode: true, schemaName: true, settings: true },
    });

    if (!tenant) {
      throw new AppException('Tenant not found', 'NOT_FOUND', HttpStatus.NOT_FOUND);
    }

    if (tenant.isolationMode === 'DEDICATED') {
      return { status: 'completed', isolationMode: 'DEDICATED', schemaName: tenant.schemaName };
    }

    const settings = tenant.settings as Record<string, any>;
    const jobId = settings?.migrationJobId;
    if (!jobId) {
      return { status: 'none', isolationMode: 'SHARED' };
    }

    const job = await this.migrationQueue.getJob(jobId);
    if (!job) {
      return { status: 'unknown', jobId };
    }

    const state = await job.getState();
    return {
      status: state,
      jobId,
      progress: job.progress,
      failedReason: job.failedReason || null,
    };
  }

  async invalidateCache(tenantId: string) {
    await this.cache.invalidate(tenantId);
  }
}
