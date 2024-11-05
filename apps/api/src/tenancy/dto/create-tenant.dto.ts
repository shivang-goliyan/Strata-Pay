import { IsString, IsEmail, MinLength, IsOptional, IsEnum, Matches } from 'class-validator';

export class CreateTenantDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsString()
  @Matches(/^[a-z0-9][a-z0-9-]*[a-z0-9]$/, {
    message: 'slug must be lowercase alphanumeric with hyphens, no leading/trailing hyphens',
  })
  slug!: string;

  @IsEmail()
  adminEmail!: string;

  @IsString()
  @MinLength(8)
  adminPassword!: string;

  @IsOptional()
  @IsEnum(['SHARED', 'DEDICATED'])
  isolationMode?: 'SHARED' | 'DEDICATED';
}
