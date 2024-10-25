import { Body, Controller, Delete, Get, Param, Post, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import { CreateApiKeyDto } from './dto/create-api-key.dto';
import { JwtAuthGuard } from './jwt-auth.guard';
import { PermissionGuard } from './permission.guard';
import { CurrentUser, RequirePermission } from './decorators';

@Controller('api-keys')
@UseGuards(JwtAuthGuard, PermissionGuard)
export class ApiKeyController {
  constructor(private auth: AuthService) {}

  @Post()
  @RequirePermission('api_key:write')
  create(
    @Body() dto: CreateApiKeyDto,
    @CurrentUser() user: { id: string; tenantId: string },
  ) {
    return this.auth.createApiKey(dto, user);
  }

  @Delete(':id')
  @RequirePermission('api_key:write')
  revoke(
    @Param('id') id: string,
    @CurrentUser() user: { tenantId: string },
  ) {
    return this.auth.revokeApiKey(id, user.tenantId);
  }

  @Get()
  @RequirePermission('api_key:read')
  list(@CurrentUser() user: { tenantId: string }) {
    return this.auth.listApiKeys(user.tenantId);
  }
}
