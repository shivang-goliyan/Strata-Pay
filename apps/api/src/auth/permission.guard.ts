import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLE_PERMISSIONS } from '@stratapay/shared';
import { PERMISSIONS_KEY } from './decorators';

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!required?.length) return true;

    const user = ctx.switchToHttp().getRequest().user;
    if (!user) return false;

    let effective: Set<string>;
    if (user.isApiKey) {
      effective = new Set(user.permissions || []);
    } else {
      const rolePerms = ROLE_PERMISSIONS[user.role] || [];
      const userPerms = Array.isArray(user.permissions) ? user.permissions : [];
      effective = new Set([...rolePerms, ...userPerms]);
    }

    return required.every((p) => effective.has(p));
  }
}
