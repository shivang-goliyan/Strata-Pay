import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { User } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AppException } from '../common/exceptions/app.exception';
import { HttpStatus } from '@nestjs/common';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { InviteDto } from './dto/invite.dto';
import { VerifyMagicLinkDto } from './dto/verify-magic-link.dto';
import { CreateApiKeyDto } from './dto/create-api-key.dto';

const REFRESH_TOKEN_EXPIRY_DAYS = 7;

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    const existing = await this.prisma.user.findUnique({
      where: { tenantId_email: { tenantId: dto.tenantId, email: dto.email } },
    });
    if (existing) {
      throw new AppException('Email already registered for this tenant', 'DUPLICATE_EMAIL', HttpStatus.CONFLICT);
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        passwordHash,
        tenantId: dto.tenantId,
      },
    });

    const tokens = await this.issueTokens(user);
    return { user: this.sanitize(user), ...tokens };
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findFirst({
      where: { email: dto.email, isActive: true },
    });
    if (!user?.passwordHash) {
      throw new AppException('Invalid credentials', 'INVALID_CREDENTIALS', HttpStatus.UNAUTHORIZED);
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      throw new AppException('Invalid credentials', 'INVALID_CREDENTIALS', HttpStatus.UNAUTHORIZED);
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const tokens = await this.issueTokens(user);
    return { user: this.sanitize(user), ...tokens };
  }

  async refreshToken(dto: RefreshTokenDto) {
    const hash = this.hashToken(dto.refreshToken);
    const token = await this.prisma.refreshToken.findFirst({
      where: { tokenHash: hash },
      include: { user: true },
    });

    if (!token) {
      throw new AppException('Invalid refresh token', 'INVALID_TOKEN', HttpStatus.UNAUTHORIZED);
    }

    if (token.isUsed) {
      // token reuse — nuke everything for this user
      await this.prisma.refreshToken.updateMany({
        where: { userId: token.userId },
        data: { isUsed: true },
      });
      throw new AppException('Token reuse detected, all sessions revoked', 'TOKEN_REUSE', HttpStatus.UNAUTHORIZED);
    }

    if (token.expiresAt < new Date()) {
      throw new AppException('Refresh token expired', 'TOKEN_EXPIRED', HttpStatus.UNAUTHORIZED);
    }

    const accessToken = this.signAccessToken(token.user);
    const refresh = await this.createRefreshToken(token.userId);

    await this.prisma.refreshToken.update({
      where: { id: token.id },
      data: { isUsed: true, replacedBy: refresh.id },
    });

    return { accessToken, refreshToken: refresh.raw };
  }

  async invite(dto: InviteDto, inviter: { tenantId: string }) {
    const raw = randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(raw);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await this.prisma.magicLink.create({
      data: {
        email: dto.email,
        tenantId: inviter.tenantId,
        tokenHash,
        role: dto.role,
        expiresAt,
      },
    });

    // TODO: wire up email transport once we pick a provider
    console.log(`Magic link for ${dto.email}: ${raw}`);
    return { message: 'Invitation sent' };
  }

  async verifyMagicLink(dto: VerifyMagicLinkDto) {
    const hash = this.hashToken(dto.token);
    const link = await this.prisma.magicLink.findFirst({
      where: { tokenHash: hash },
    });

    if (!link) {
      throw new AppException('Invalid magic link', 'INVALID_MAGIC_LINK', HttpStatus.UNAUTHORIZED);
    }
    if (link.usedAt) {
      throw new AppException('Magic link already used', 'MAGIC_LINK_USED', HttpStatus.UNAUTHORIZED);
    }
    if (link.expiresAt < new Date()) {
      throw new AppException('Magic link expired', 'MAGIC_LINK_EXPIRED', HttpStatus.UNAUTHORIZED);
    }

    await this.prisma.magicLink.update({
      where: { id: link.id },
      data: { usedAt: new Date() },
    });

    let user = await this.prisma.user.findUnique({
      where: { tenantId_email: { tenantId: link.tenantId, email: link.email } },
    });

    if (!user) {
      user = await this.prisma.user.create({
        data: {
          email: link.email,
          tenantId: link.tenantId,
          role: link.role,
        },
      });
    }

    const tokens = await this.issueTokens(user);
    return { user: this.sanitize(user), ...tokens };
  }

  // --- API key management ---

  async createApiKey(dto: CreateApiKeyDto, actor: { id: string; tenantId: string }) {
    const raw = randomBytes(32).toString('hex');
    const prefix = raw.substring(0, 8);
    const lastFour = raw.substring(raw.length - 4);
    const keyHash = await bcrypt.hash(raw, 10);

    const permissions = dto.permissions || [];

    const apiKey = await this.prisma.apiKey.create({
      data: {
        tenantId: actor.tenantId,
        createdBy: actor.id,
        name: dto.name,
        keyHash,
        prefix,
        lastFour,
        permissions,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
      },
    });

    return {
      id: apiKey.id,
      key: raw, // shown once, never stored
      prefix,
      lastFour,
      name: dto.name,
      permissions,
      expiresAt: apiKey.expiresAt,
      createdAt: apiKey.createdAt,
    };
  }

  async revokeApiKey(keyId: string, tenantId: string) {
    const apiKey = await this.prisma.apiKey.findFirst({
      where: { id: keyId, tenantId },
    });
    if (!apiKey) {
      throw new AppException('API key not found', 'NOT_FOUND', HttpStatus.NOT_FOUND);
    }

    await this.prisma.apiKey.update({
      where: { id: keyId },
      data: { isRevoked: true },
    });

    return { message: 'API key revoked' };
  }

  async listApiKeys(tenantId: string) {
    const keys = await this.prisma.apiKey.findMany({
      where: { tenantId },
      select: {
        id: true,
        name: true,
        prefix: true,
        lastFour: true,
        permissions: true,
        lastUsedAt: true,
        expiresAt: true,
        isRevoked: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    return keys;
  }

  async validateApiKey(rawKey: string) {
    const prefix = rawKey.substring(0, 8);
    const apiKey = await this.prisma.apiKey.findFirst({
      where: { prefix },
    });

    if (!apiKey) {
      throw new AppException('Invalid API key', 'INVALID_API_KEY', HttpStatus.UNAUTHORIZED);
    }

    const valid = await bcrypt.compare(rawKey, apiKey.keyHash);
    if (!valid) {
      throw new AppException('Invalid API key', 'INVALID_API_KEY', HttpStatus.UNAUTHORIZED);
    }

    if (apiKey.isRevoked) {
      throw new AppException('API key has been revoked', 'API_KEY_REVOKED', HttpStatus.UNAUTHORIZED);
    }
    if (apiKey.expiresAt && apiKey.expiresAt < new Date()) {
      throw new AppException('API key expired', 'API_KEY_EXPIRED', HttpStatus.UNAUTHORIZED);
    }

    this.prisma.apiKey.update({
      where: { id: apiKey.id },
      data: { lastUsedAt: new Date() },
    }).catch(() => {}); // fire and forget

    return {
      id: apiKey.id,
      tenantId: apiKey.tenantId,
      permissions: apiKey.permissions as string[],
      isApiKey: true,
    };
  }

  // --- private helpers ---

  private signAccessToken(user: User): string {
    return this.jwt.sign({
      sub: user.id,
      email: user.email,
      tenantId: user.tenantId,
      role: user.role,
      permissions: user.permissions,
    });
  }

  private async createRefreshToken(userId: string) {
    const raw = randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(raw);
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + REFRESH_TOKEN_EXPIRY_DAYS);

    const record = await this.prisma.refreshToken.create({
      data: { userId, tokenHash, expiresAt },
    });

    return { id: record.id, raw };
  }

  private async issueTokens(user: User) {
    const accessToken = this.signAccessToken(user);
    const refresh = await this.createRefreshToken(user.id);
    return { accessToken, refreshToken: refresh.raw };
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private sanitize(user: User) {
    return {
      id: user.id,
      email: user.email,
      tenantId: user.tenantId,
      role: user.role,
      permissions: user.permissions,
      lastLoginAt: user.lastLoginAt,
      isActive: user.isActive,
    };
  }
}
