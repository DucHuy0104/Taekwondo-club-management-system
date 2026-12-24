import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { RecordStatus } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class SettingUpdateItemDto {
  @ApiProperty({ example: 'absence_alert_threshold' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Khóa cấu hình phải là chuỗi.' })
  @IsNotEmpty({ message: 'Khóa cấu hình không được để trống.' })
  @MaxLength(100)
  key: string;

  @ApiProperty({ example: '3' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Giá trị cấu hình phải là chuỗi.' })
  @MaxLength(255)
  value: string;
}

export class UpdateSettingsDto {
  @ApiProperty({
    type: [SettingUpdateItemDto],
    description: 'Danh sách các khóa cấu hình toàn hệ thống cần cập nhật',
  })
  @IsArray({ message: 'Danh sách cấu hình phải là mảng.' })
  @ArrayMinSize(1, { message: 'Cần truyền ít nhất 1 cấu hình để cập nhật.' })
  @ValidateNested({ each: true })
  @Type(() => SettingUpdateItemDto)
  settings: SettingUpdateItemDto[];
}

export class CreateBranchDto {
  @ApiProperty({ example: 'CN-03', description: 'Mã chi nhánh duy nhất' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString({ message: 'Mã chi nhánh phải là chuỗi.' })
  @Matches(/^[A-Z0-9_-]{2,32}$/, {
    message:
      'Mã chi nhánh chỉ gồm chữ in hoa, số, dấu gạch ngang/dưới (2-32 ký tự).',
  })
  code: string;

  @ApiProperty({ example: 'Cơ sở 3 - Quận 7' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Tên chi nhánh phải là chuỗi.' })
  @IsNotEmpty({ message: 'Vui lòng nhập tên chi nhánh.' })
  @MaxLength(150)
  name: string;

  @ApiPropertyOptional({ example: '123 Nguyễn Thị Thập, Quận 7, TP.HCM' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  address?: string | null;

  @ApiPropertyOptional({ enum: RecordStatus, default: RecordStatus.active })
  @IsOptional()
  @IsEnum(RecordStatus, { message: 'Trạng thái chi nhánh không hợp lệ.' })
  status?: RecordStatus;
}

export class UpdateBranchDto {
  @ApiPropertyOptional({ example: 'Cơ sở 3 - Quận 7 (Mới)' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString({ message: 'Tên chi nhánh phải là chuỗi.' })
  @IsNotEmpty({ message: 'Tên chi nhánh không được để trống.' })
  @MaxLength(150)
  name?: string;

  @ApiPropertyOptional({ example: '456 Huỳnh Tấn Phát, Quận 7, TP.HCM' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  address?: string | null;

  @ApiPropertyOptional({ enum: RecordStatus })
  @IsOptional()
  @IsEnum(RecordStatus, { message: 'Trạng thái chi nhánh không hợp lệ.' })
  status?: RecordStatus;
}
