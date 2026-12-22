import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Gender, StudentStatus } from '@prisma/client';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class CreateStudentDto {
  @ApiProperty({ description: 'UUID chi nhánh đăng ký (BR-12)' })
  @IsUUID('4', { message: 'branchId phải là UUID hợp lệ.' })
  branchId: string;

  @ApiProperty({ example: 'Lê Minh Khôi' })
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập họ tên võ sinh.' })
  @MaxLength(150)
  fullName: string;

  @ApiProperty({ example: '2015-05-12', description: 'Ngày sinh (YYYY-MM-DD)' })
  @IsDateString({}, { message: 'Ngày sinh phải đúng định dạng YYYY-MM-DD.' })
  dateOfBirth: string;

  @ApiProperty({ enum: Gender, example: Gender.male })
  @IsEnum(Gender, { message: 'Giới tính không hợp lệ.' })
  gender: Gender;

  @ApiPropertyOptional({ example: '0912345678' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @ApiPropertyOptional({
    description: 'Ghi chú sức khỏe tùy chọn (OQ-03 — không bắt buộc)',
  })
  @IsOptional()
  @IsString()
  healthNote?: string;

  @ApiPropertyOptional({ description: 'UUID cấp đai hiện tại (mặc định Đai Trắng)' })
  @IsOptional()
  @IsUUID('4')
  currentBeltId?: string;

  @ApiPropertyOptional({ description: 'UUID tài khoản gia đình (Family Account)' })
  @IsOptional()
  @IsUUID('4')
  familyAccountId?: string;

  @ApiPropertyOptional({
    description:
      'Xác nhận đồng ý của phụ huynh/người giám hộ (bắt buộc để kích hoạt võ sinh dưới ngưỡng tuổi BR-04)',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  guardianConsentConfirmed?: boolean;

  @ApiPropertyOptional({
    enum: [StudentStatus.pending, StudentStatus.trial, StudentStatus.active],
    default: StudentStatus.pending,
  })
  @IsOptional()
  @IsEnum(StudentStatus)
  status?: StudentStatus;
}
