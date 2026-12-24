import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AttendanceStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class AttendanceRecordInputDto {
  @ApiProperty({ description: 'UUID võ sinh cần điểm danh' })
  @IsUUID(undefined, { message: 'studentId phải là UUID hợp lệ.' })
  studentId: string;

  @ApiProperty({
    enum: AttendanceStatus,
    example: AttendanceStatus.present,
    description: 'Trạng thái điểm danh của võ sinh trong buổi học',
  })
  @IsEnum(AttendanceStatus, {
    message: 'Trạng thái điểm danh không hợp lệ.',
  })
  status: AttendanceStatus;

  @ApiPropertyOptional({
    example: 'Tập bài quyền số 2 tiến bộ rõ rệt',
    maxLength: 500,
    description: 'Ghi chú chuyên môn của HLV cho võ sinh trong buổi học',
  })
  @IsOptional()
  @IsString({ message: 'Ghi chú phải là chuỗi ký tự.' })
  @MaxLength(500, { message: 'Ghi chú chuyên môn tối đa 500 ký tự.' })
  trainingNote?: string | null;
}

export class SaveSessionAttendanceDto {
  @ApiProperty({
    type: [AttendanceRecordInputDto],
    description: 'Danh sách bản ghi điểm danh của các võ sinh trong buổi học',
  })
  @IsArray({ message: 'Danh sách điểm danh phải là mảng.' })
  @ArrayMinSize(1, {
    message: 'Cần có ít nhất 1 bản ghi điểm danh để lưu.',
  })
  @ArrayMaxSize(1000, {
    message: 'Tối đa 1000 bản ghi điểm danh trong một lần lưu.',
  })
  @ValidateNested({ each: true })
  @Type(() => AttendanceRecordInputDto)
  records: AttendanceRecordInputDto[];
}

export class LateCheckInDto {
  @ApiProperty({ description: 'UUID võ sinh đi trễ cần điểm danh bù' })
  @IsUUID(undefined, { message: 'studentId phải là UUID hợp lệ.' })
  studentId: string;

  @ApiPropertyOptional({
    example: 'Kẹt xe vào sân lúc 17:45',
    maxLength: 500,
    description: 'Ghi chú lý do đi trễ hoặc ghi chú luyện tập (tùy chọn)',
  })
  @IsOptional()
  @IsString({ message: 'Ghi chú phải là chuỗi ký tự.' })
  @MaxLength(500, { message: 'Ghi chú tối đa 500 ký tự.' })
  trainingNote?: string | null;
}
