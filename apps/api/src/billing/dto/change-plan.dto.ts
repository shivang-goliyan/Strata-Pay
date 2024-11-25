import { IsString, IsNotEmpty, IsOptional, IsIn } from 'class-validator';

export class ChangePlanDto {
  @IsString()
  @IsNotEmpty()
  targetPlanId!: string;

  @IsOptional()
  @IsIn(['immediate', 'period_end'])
  effectiveAt?: 'immediate' | 'period_end';
}
