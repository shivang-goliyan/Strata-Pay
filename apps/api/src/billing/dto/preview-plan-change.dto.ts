import { IsString, IsNotEmpty } from 'class-validator';

export class PreviewPlanChangeDto {
  @IsString()
  @IsNotEmpty()
  targetPlanId!: string;
}
