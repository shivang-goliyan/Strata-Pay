import { IsOptional, IsInt, Min, Max, IsEnum, IsString } from 'class-validator';
import { Type } from 'class-transformer';

export class ListTenantsDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @IsEnum(['ACTIVE', 'SUSPENDED', 'CHURNED'])
  status?: 'ACTIVE' | 'SUSPENDED' | 'CHURNED';

  @IsOptional()
  @IsEnum(['SHARED', 'DEDICATED'])
  isolationMode?: 'SHARED' | 'DEDICATED';

  @IsOptional()
  @IsString()
  search?: string;
}
