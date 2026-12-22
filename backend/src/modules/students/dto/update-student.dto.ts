import { ApiPropertyOptional } from '@nestjs/swagger';
import { Gender, StudentStatus } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class UpdateStudentDto {
  @ApiPropertyOptional({ example: 'Lê Minh Khôi' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  fullName?: string;

  @ApiPropertyOptional({ enum: Gender })
  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender;

  @ApiPropertyOptional({ example: '0912345678' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  healthNote?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  currentBeltId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  familyAccountId?: string | null;

  @ApiPropertyOptional({
    description: 'Ghi nhận xác nhận đồng ý của phụ huynh (BR-04)',
  })
  @IsOptional()
  @IsBoolean()
  guardianConsentConfirmed?: boolean;

  @ApiPropertyOptional({ enum: StudentStatus })
  @IsOptional()
  @IsEnum(StudentStatus)
  status?: StudentStatus;
}
