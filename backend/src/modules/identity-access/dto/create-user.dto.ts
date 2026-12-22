import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
} from 'class-validator';
import { RoleCode } from '../constants/roles.enum';

export class CreateUserDto {
  @ApiProperty({ example: 'Nguyễn Văn A' })
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập họ và tên.' })
  fullName: string;

  @ApiPropertyOptional({ example: 'hlv.a@taekwondo.local' })
  @IsOptional()
  @IsEmail({}, { message: 'Email không đúng định dạng.' })
  email?: string;

  @ApiPropertyOptional({ example: '0901234567' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiProperty({ example: 'Password@123' })
  @IsString()
  @MinLength(8, { message: 'Mật khẩu phải có ít nhất 8 ký tự.' })
  password: string;

  @ApiProperty({ enum: RoleCode, isArray: true, example: [RoleCode.INSTRUCTOR] })
  @IsArray()
  @ArrayMinSize(1, { message: 'Tài khoản phải có ít nhất 1 vai trò.' })
  @IsEnum(RoleCode, { each: true })
  roles: RoleCode[];

  @ApiPropertyOptional({
    description: 'Mã chi nhánh phạm vi (để trống nếu áp dụng toàn CLB cho Admin)',
  })
  @IsOptional()
  @IsUUID('4', { message: 'branchId phải là UUID hợp lệ.' })
  branchId?: string;
}
