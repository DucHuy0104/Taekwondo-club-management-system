import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Gender, StudentStatus } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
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

export class CreateStudentDto {
  @ApiProperty({ description: 'UUID chi nhánh đăng ký (BR-12)' })
  @IsUUID(undefined, { message: 'Vui lòng chọn chi nhánh hợp lệ.' })
  branchId: string;

  @ApiProperty({ example: 'Lê Minh Khôi' })
  @Transform(trimIfString)
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập họ tên võ sinh.' })
  @MaxLength(150, { message: 'Họ tên võ sinh tối đa 150 ký tự.' })
  fullName: string;

  @ApiProperty({ example: '2015-05-12', description: 'Ngày sinh (YYYY-MM-DD)' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'Ngày sinh phải đúng định dạng YYYY-MM-DD (năm gồm 4 chữ số).',
  })
  @IsDateString({}, { message: 'Ngày sinh không hợp lệ.' })
  dateOfBirth: string;

  @ApiProperty({ enum: Gender, example: Gender.male })
  @IsEnum(Gender, { message: 'Giới tính không hợp lệ.' })
  gender: Gender;

  @ApiPropertyOptional({ example: '0912345678' })
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed === '' ? undefined : trimmed;
  })
  @IsOptional()
  @IsString()
  @Matches(/^[0-9+\-\s().]{8,20}$/, {
    message: 'Số điện thoại không hợp lệ (chỉ gồm chữ số, 8–20 ký tự).',
  })
  @MaxLength(32)
  phone?: string;

  @ApiPropertyOptional({
    description: 'Ghi chú sức khỏe tùy chọn (OQ-03 — không bắt buộc)',
  })
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed === '' ? undefined : trimmed;
  })
  @IsOptional()
  @IsString()
  healthNote?: string;

  @ApiPropertyOptional({ description: 'UUID cấp đai hiện tại (mặc định Đai Trắng)' })
  @Transform(({ value }: { value: unknown }) => (value === '' ? undefined : value))
  @IsOptional()
  @IsUUID(undefined, { message: 'Cấp đai không hợp lệ.' })
  currentBeltId?: string;

  @ApiPropertyOptional({ description: 'UUID tài khoản gia đình (Family Account)' })
  @Transform(({ value }: { value: unknown }) => (value === '' ? undefined : value))
  @IsOptional()
  @IsUUID(undefined, { message: 'Tài khoản gia đình không hợp lệ.' })
  familyAccountId?: string;

  @ApiPropertyOptional({
    description:
      'Xác nhận đồng ý của phụ huynh/người giám hộ (bắt buộc để kích hoạt võ sinh dưới ngưỡng tuổi BR-04)',
    default: false,
  })
  @IsOptional()
  @IsBoolean({ message: 'Giá trị xác nhận phụ huynh không hợp lệ.' })
  guardianConsentConfirmed?: boolean;

  @ApiPropertyOptional({
    enum: [StudentStatus.pending, StudentStatus.trial, StudentStatus.active],
    default: StudentStatus.pending,
  })
  @IsOptional()
  @IsEnum(StudentStatus, { message: 'Trạng thái võ sinh không hợp lệ.' })
  status?: StudentStatus;
}
