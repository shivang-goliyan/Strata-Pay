import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    return ctx.switchToHttp().getRequest().user;
  },
);

export const PERMISSIONS_KEY = 'permissions';

export function RequirePermission(...permissions: string[]) {
  return SetMetadata(PERMISSIONS_KEY, permissions);
}
