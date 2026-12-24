import { ApiPropertyOptional } from '@nestjs/swagger';
import { Gender, StudentStatus } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

const trimIfString = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class UpdateStudentDto {
  @ApiPropertyOptional({ example: 'Lê Minh Khôi' })
  @Transform(trimIfString)
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Họ tên võ sinh không được để trống.' })
  @MaxLength(150, { message: 'Họ tên võ sinh tối đa 150 ký tự.' })
  fullName?: string;

  @ApiPropertyOptional({ enum: Gender })
  @IsOptional()
  @IsEnum(Gender, { message: 'Giới tính không hợp lệ.' })
  gender?: Gender;

  @ApiPropertyOptional({ example: '0912345678' })
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  })
  @IsOptional()
  @IsString()
  @Matches(/^[0-9+\-\s().]{8,20}$/, {
    message: 'Số điện thoại không hợp lệ (chỉ gồm chữ số, 8–20 ký tự).',
  })
  @MaxLength(32)
  phone?: string | null;

  @ApiPropertyOptional()
  @Transform(trimIfString)
  @IsOptional()
  @IsString()
  healthNote?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID(undefined, { message: 'Cấp đai không hợp lệ.' })
  currentBeltId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID(undefined, { message: 'Tài khoản gia đình không hợp lệ.' })
  familyAccountId?: string | null;

  @ApiPropertyOptional({
    description: 'Ghi nhận xác nhận đồng ý của phụ huynh (BR-04)',
  })
  @IsOptional()
  @IsBoolean()
  guardianConsentConfirmed?: boolean;

  @ApiPropertyOptional({ enum: StudentStatus })
  @IsOptional()
  @IsEnum(StudentStatus, { message: 'Trạng thái võ sinh không hợp lệ.' })
  status?: StudentStatus;
}
