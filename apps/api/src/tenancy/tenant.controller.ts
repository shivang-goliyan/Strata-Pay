import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { SuperAdminGuard } from '../common/guards/super-admin.guard';
import { TenantService } from './tenant.service';
import { CreateTenantDto } from './dto/create-tenant.dto';
import { ListTenantsDto } from './dto/list-tenants.dto';

@Controller('tenants')
@UseGuards(AuthGuard('jwt'), SuperAdminGuard)
export class TenantController {
  constructor(private tenantService: TenantService) {}

  @Get()
  list(@Query() query: ListTenantsDto) {
    return this.tenantService.list(query);
  }

  @Post()
  create(@Body() dto: CreateTenantDto) {
    return this.tenantService.create(dto);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.tenantService.findById(id);
  }

  @Patch(':id/isolation')
  upgradeIsolation(@Param('id') id: string) {
    return this.tenantService.triggerIsolationUpgrade(id);
  }

  @Get(':id/isolation/status')
  isolationStatus(@Param('id') id: string) {
    return this.tenantService.getIsolationStatus(id);
  }
}
