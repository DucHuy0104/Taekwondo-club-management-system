import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
} from 'class-validator';

export class CreateInstructorDto {
  @ApiProperty({ description: 'UUID chi nhánh công tác (BR-12)' })
  @IsUUID('4', { message: 'branchId phải là UUID hợp lệ.' })
  branchId: string;

  @ApiProperty({ example: 'HLV Trần Minh Tuấn' })
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập họ tên huấn luyện viên.' })
  fullName: string;

  @ApiProperty({ example: 'hlv.tuan@taekwondo.local' })
  @IsEmail({}, { message: 'Email không đúng định dạng.' })
  email: string;

  @ApiPropertyOptional({ example: '0902223344' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiProperty({ example: 'Instructor@123' })
  @IsString()
  @MinLength(8, { message: 'Mật khẩu phải có ít nhất 8 ký tự.' })
  password: string;

  @ApiPropertyOptional({ description: 'UUID cấp đai hiện tại của HLV' })
  @IsOptional()
  @IsUUID('4')
  beltRankId?: string;

  @ApiPropertyOptional({
    example: ['HLV Quốc gia Cấp 1', 'Trọng tài quyền WT'],
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  certificates?: string[];
}
