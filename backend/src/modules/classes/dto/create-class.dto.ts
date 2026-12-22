import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ClassStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class ClassScheduleInputDto {
  @ApiProperty({ description: 'UUID huấn luyện viên phụ trách ca học' })
  @IsUUID('4', { message: 'instructorId phải là UUID hợp lệ.' })
  instructorId: string;

  @ApiProperty({
    example: 2,
    description: 'Thứ trong tuần (1 = Thứ 2 ... 7 = Chủ Nhật)',
  })
  @IsInt()
  @Min(1)
  @Max(7)
  dayOfWeek: number;

  @ApiProperty({ example: '17:30' })
  @IsString()
  @Matches(/^\d{2}:\d{2}$/, { message: 'startTime phải theo định dạng HH:mm.' })
  startTime: string;

  @ApiProperty({ example: '19:00' })
  @IsString()
  @Matches(/^\d{2}:\d{2}$/, { message: 'endTime phải theo định dạng HH:mm.' })
  endTime: string;

  @ApiPropertyOptional({ example: 'Phòng tập A1' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  roomName?: string;
}

export class CreateClassDto {
  @ApiProperty({ description: 'UUID chi nhánh mở lớp (BR-12)' })
  @IsUUID('4', { message: 'branchId phải là UUID hợp lệ.' })
  branchId: string;

  @ApiPropertyOptional({ example: 'CLS-NHI-01' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  code?: string;

  @ApiProperty({ example: 'Lớp Thiếu Nhi Cơ Bản T2-T4-T6' })
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập tên lớp học.' })
  @MaxLength(150)
  name: string;

  @ApiPropertyOptional({ example: '6-11 tuổi / Đai Trắng - Vàng' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  targetGroup?: string;

  @ApiPropertyOptional({
    example: 20,
    default: 0,
    description: 'Sức chứa lớp học (0 = không giới hạn, 1..500 = giới hạn sĩ số — CR-02)',
  })
  @IsOptional()
  @IsInt({ message: 'Sức chứa phải là số nguyên.' })
  @Min(0, { message: 'Sức chứa không được nhỏ hơn 0.' })
  @Max(500, { message: 'Sức chứa giới hạn tối đa là 500 (hoặc chọn 0 cho không giới hạn).' })
  maxCapacity?: number;

  @ApiPropertyOptional({ example: '#2563EB' })
  @IsOptional()
  @IsString()
  @MaxLength(16)
  colorHex?: string;

  @ApiPropertyOptional({ enum: ClassStatus, default: ClassStatus.open })
  @IsOptional()
  @IsEnum(ClassStatus)
  status?: ClassStatus;

  @ApiPropertyOptional({ type: [ClassScheduleInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ClassScheduleInputDto)
  schedules?: ClassScheduleInputDto[];
}
