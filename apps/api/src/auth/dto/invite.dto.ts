import { IsEmail, IsEnum } from 'class-validator';
import { UserRole } from '@prisma/client';

export class InviteDto {
  @IsEmail()
  email!: string;

  @IsEnum(UserRole)
  role!: UserRole;
}
