import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UserStatus } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsArray,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateFamilyDto {
  @ApiProperty({ description: 'UUID chi nhánh' })
  @IsUUID(undefined, { message: 'branchId phải là UUID hợp lệ.' })
  branchId: string;

  @ApiProperty({ example: 'Nguyễn Văn Hùng' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập họ tên phụ huynh/người giám hộ.' })
  @MaxLength(150)
  guardianName: string;

  @ApiProperty({ example: '0901234567' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập số điện thoại phụ huynh.' })
  @MaxLength(32)
  phone: string;

  @ApiPropertyOptional({ example: 'phuhuynh@example.com' })
  @Transform(({ value }) =>
    typeof value === 'string' && value.trim() === '' ? undefined : value,
  )
  @IsOptional()
  @IsEmail({}, { message: 'Email không đúng định dạng.' })
  @MaxLength(150)
  email?: string;

  @ApiProperty({ example: 'Parent@123', minLength: 8 })
  @IsString()
  @MinLength(8, { message: 'Mật khẩu phải có ít nhất 8 ký tự.' })
  @MaxLength(128)
  password: string;

  @ApiPropertyOptional({
    type: [String],
    description: 'Danh sách UUID học viên gắn vào hộ gia đình',
  })
  @IsOptional()
  @IsArray()
  @IsUUID(undefined, { each: true, message: 'Mỗi studentId phải là UUID hợp lệ.' })
  studentIds?: string[];
}

export class UpdateFamilyDto {
  @ApiPropertyOptional({ example: 'Nguyễn Văn Hùng' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Họ tên phụ huynh không được để trống.' })
  @MaxLength(150)
  guardianName?: string;

  @ApiPropertyOptional({ example: '0901234567' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Số điện thoại không được để trống.' })
  @MaxLength(32)
  phone?: string;

  @ApiPropertyOptional({ example: 'phuhuynh@example.com' })
  @Transform(({ value }) =>
    typeof value === 'string' && value.trim() === '' ? null : value,
  )
  @IsOptional()
  @IsEmail({}, { message: 'Email không đúng định dạng.' })
  @MaxLength(150)
  email?: string | null;

  @ApiPropertyOptional({ enum: UserStatus })
  @IsOptional()
  @IsEnum(UserStatus, { message: 'Trạng thái tài khoản không hợp lệ.' })
  status?: UserStatus;

  @ApiPropertyOptional({
    type: [String],
    description: 'Danh sách UUID học viên thay thế toàn bộ liên kết hiện tại',
  })
  @IsOptional()
  @IsArray()
  @IsUUID(undefined, { each: true, message: 'Mỗi studentId phải là UUID hợp lệ.' })
  studentIds?: string[];
}

export class ProvisionStudentAccountDto {
  @ApiPropertyOptional({ example: 'hocvien@taekwondo.local' })
  @Transform(({ value }) =>
    typeof value === 'string' && value.trim() === '' ? undefined : value,
  )
  @IsOptional()
  @IsEmail({}, { message: 'Email không đúng định dạng.' })
  @MaxLength(150)
  email?: string;

  @ApiPropertyOptional({ example: '0912345678' })
  @Transform(({ value }) =>
    typeof value === 'string' && value.trim() === '' ? undefined : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @ApiProperty({ example: 'Student@123', minLength: 8 })
  @IsString()
  @MinLength(8, { message: 'Mật khẩu phải có ít nhất 8 ký tự.' })
  @MaxLength(128)
  password: string;
}
