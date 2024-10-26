import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { HttpStatus } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AuthService } from '../auth.service';
import { PrismaService } from '../../prisma/prisma.service';
import { PermissionGuard } from '../permission.guard';
import { Reflector } from '@nestjs/core';
import { ExecutionContext } from '@nestjs/common';

jest.mock('bcrypt');
const mockBcrypt = bcrypt as jest.Mocked<typeof bcrypt>;

function mockPrisma() {
  return {
    user: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    refreshToken: {
      create: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    magicLink: {
      create: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    apiKey: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
    },
  };
}

const fakeUser = {
  id: 'user-1',
  email: 'test@acme.com',
  passwordHash: '$2b$10$hashedpassword',
  tenantId: 'tenant-1',
  role: 'MEMBER',
  permissions: [],
  lastLoginAt: null,
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe('AuthService', () => {
  let service: AuthService;
  let prisma: ReturnType<typeof mockPrisma>;

  beforeEach(async () => {
    prisma = mockPrisma();
    const mod = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: { sign: jest.fn().mockReturnValue('jwt.tok') } },
      ],
    }).compile();
    service = mod.get(AuthService);
  });

  it('registers new user', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    (mockBcrypt.hash as jest.Mock).mockResolvedValue('hashed-pw');
    prisma.user.create.mockResolvedValue({ ...fakeUser, passwordHash: 'hashed-pw' });
    prisma.refreshToken.create.mockResolvedValue({ id: 'rt-1', tokenHash: 'x' });

    const result = await service.register({
      email: 'new@acme.com',
      password: 'password123',
      tenantId: 'tenant-1',
    });

    expect(result.user.email).toBe('test@acme.com');
    expect(result.accessToken).toBe('jwt.tok');
    expect(result.refreshToken).toBeDefined();
  });

  it('rejects duplicate email', async () => {
    prisma.user.findUnique.mockResolvedValue(fakeUser);

    await expect(
      service.register({ email: 'test@acme.com', password: 'pw123456', tenantId: 'tenant-1' }),
    ).rejects.toMatchObject({ status: HttpStatus.CONFLICT });
  });

  it('login returns tokens', async () => {
    prisma.user.findFirst.mockResolvedValue(fakeUser);
    (mockBcrypt.compare as jest.Mock).mockResolvedValue(true);
    prisma.user.update.mockResolvedValue(fakeUser);
    prisma.refreshToken.create.mockResolvedValue({ id: 'rt-2', tokenHash: 'x' });

    const result = await service.login({ email: 'test@acme.com', password: 'password123' });

    expect(result.accessToken).toBe('jwt.tok');
    expect(result.refreshToken).toBeDefined();
    expect(result.user.id).toBe('user-1');
  });

  it('rejects bad password', async () => {
    prisma.user.findFirst.mockResolvedValue(fakeUser);
    (mockBcrypt.compare as jest.Mock).mockResolvedValue(false);

    await expect(
      service.login({ email: 'test@acme.com', password: 'wrong' }),
    ).rejects.toMatchObject({ status: HttpStatus.UNAUTHORIZED });
  });

  it('refresh rotates tokens', async () => {
    const oldToken = {
      id: 'rt-old',
      userId: 'user-1',
      tokenHash: 'abc',
      isUsed: false,
      expiresAt: new Date(Date.now() + 86400000),
      user: fakeUser,
    };
    prisma.refreshToken.findFirst.mockResolvedValue(oldToken);
    prisma.refreshToken.create.mockResolvedValue({ id: 'rt-new', tokenHash: 'y' });
    prisma.refreshToken.update.mockResolvedValue({ ...oldToken, isUsed: true });

    const result = await service.refreshToken({ refreshToken: 'raw-token' });

    expect(result.accessToken).toBe('jwt.tok');
    expect(prisma.refreshToken.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'rt-old' },
        data: expect.objectContaining({ isUsed: true, replacedBy: 'rt-new' }),
      }),
    );
  });

  it('detects token reuse', async () => {
    prisma.refreshToken.findFirst.mockResolvedValue({
      id: 'rt-used',
      userId: 'user-1',
      tokenHash: 'abc',
      isUsed: true,
      expiresAt: new Date(Date.now() + 86400000),
      user: fakeUser,
    });
    prisma.refreshToken.updateMany.mockResolvedValue({ count: 3 });

    await expect(
      service.refreshToken({ refreshToken: 'stolen-token' }),
    ).rejects.toMatchObject({ status: HttpStatus.UNAUTHORIZED });

    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
      data: { isUsed: true },
    });
  });

  it('API key authenticates', async () => {
    const rawKey = 'a'.repeat(64);
    prisma.apiKey.findFirst.mockResolvedValue({
      id: 'ak-1',
      tenantId: 'tenant-1',
      keyHash: 'hash',
      prefix: rawKey.substring(0, 8),
      isRevoked: false,
      expiresAt: null,
      permissions: ['billing:read'],
    });
    (mockBcrypt.compare as jest.Mock).mockResolvedValue(true);
    prisma.apiKey.update.mockResolvedValue({});

    const result = await service.validateApiKey(rawKey);
    expect(result.tenantId).toBe('tenant-1');
    expect(result.isApiKey).toBe(true);
  });

  it('rejects revoked key', async () => {
    const rawKey = 'b'.repeat(64);
    prisma.apiKey.findFirst.mockResolvedValue({
      id: 'ak-2',
      tenantId: 'tenant-1',
      keyHash: 'hash',
      prefix: rawKey.substring(0, 8),
      isRevoked: true,
      expiresAt: null,
      permissions: [],
    });
    (mockBcrypt.compare as jest.Mock).mockResolvedValue(true);

    await expect(service.validateApiKey(rawKey)).rejects.toMatchObject({
      status: HttpStatus.UNAUTHORIZED,
    });
  });
});

describe('PermissionGuard', () => {
  let guard: PermissionGuard;
  let reflector: Reflector;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new PermissionGuard(reflector);
  });

  function fakeContext(user: any, perms: string[] | undefined): ExecutionContext {
    const handler = jest.fn();
    const cls = jest.fn();
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(perms as any);
    return {
      getHandler: () => handler,
      getClass: () => cls,
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    } as unknown as ExecutionContext;
  }

  it('permission guard blocks', () => {
    const ctx = fakeContext({ role: 'MEMBER', permissions: [] }, ['billing:write']);
    expect(guard.canActivate(ctx)).toBe(false);
  });

  it('permission guard allows', () => {
    const ctx = fakeContext({ role: 'TENANT_ADMIN', permissions: [] }, ['billing:write']);
    expect(guard.canActivate(ctx)).toBe(true);
  });
});
