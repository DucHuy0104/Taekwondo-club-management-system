import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ClassStatus, RecordStatus, SessionStatus } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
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

export class UpdateClassDto {
  @ApiPropertyOptional({ example: 'Lớp Thiếu Nhi Nâng Cao' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Tên lớp học không được để trống.' })
  @MaxLength(150)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  targetGroup?: string;

  @ApiPropertyOptional({
    example: 25,
    description: '0 = không giới hạn, 1..500 = giới hạn sĩ số (CR-02)',
  })
  @IsOptional()
  @IsInt({ message: 'Sức chứa phải là số nguyên.' })
  @Min(0, { message: 'Sức chứa không được nhỏ hơn 0.' })
  @Max(500, { message: 'Sức chứa giới hạn tối đa là 500 (hoặc chọn 0 cho không giới hạn).' })
  maxCapacity?: number;

  @ApiPropertyOptional({ example: '#16A34A' })
  @IsOptional()
  @IsString()
  @MaxLength(16)
  colorHex?: string;

  @ApiPropertyOptional({ enum: ClassStatus })
  @IsOptional()
  @IsEnum(ClassStatus)
  status?: ClassStatus;
}

export class EnrollStudentDto {
  @ApiProperty({ description: 'UUID võ sinh cần ghi danh vào lớp' })
  @IsUUID('4', { message: 'studentId phải là UUID hợp lệ.' })
  studentId: string;
}

export class TransferStudentDto {
  @ApiProperty({ description: 'UUID võ sinh cần chuyển lớp' })
  @IsUUID('4')
  studentId: string;

  @ApiProperty({ description: 'UUID lớp hiện tại' })
  @IsUUID('4')
  fromClassId: string;

  @ApiProperty({ description: 'UUID lớp đích' })
  @IsUUID('4')
  toClassId: string;

  @ApiPropertyOptional({ example: 'Chuyển ca tối phù hợp lịch học văn hóa' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string;
}

export class GenerateSessionsDto {
  @ApiProperty({ example: '2026-12-22', description: 'Ngày bắt đầu (YYYY-MM-DD)' })
  @IsDateString()
  fromDate: string;

  @ApiProperty({ example: '2027-01-05', description: 'Ngày kết thúc (YYYY-MM-DD)' })
  @IsDateString()
  toDate: string;
}

export class UpdateSessionDto {
  @ApiPropertyOptional({ description: 'UUID HLV dạy thay (null để gỡ dạy thay)' })
  @IsOptional()
  @IsUUID('4')
  substituteInstructorId?: string | null;

  @ApiPropertyOptional({ enum: SessionStatus })
  @IsOptional()
  @IsEnum(SessionStatus)
  status?: SessionStatus;
}

export class UpdateInstructorDto {
  @ApiPropertyOptional({ example: 'HLV Nguyễn Hoàng Nam' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Họ tên HLV không được để trống.' })
  @MaxLength(150)
  fullName?: string;

  @ApiPropertyOptional({ example: '0901234567' })
  @Transform(({ value }) =>
    typeof value === 'string' && value.trim() === '' ? null : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string | null;

  @ApiPropertyOptional({ description: 'UUID cấp đai HLV (null để bỏ chọn)' })
  @Transform(({ value }) =>
    typeof value === 'string' && value.trim() === '' ? null : value,
  )
  @IsOptional()
  @IsUUID(undefined, { message: 'beltRankId phải là UUID hợp lệ.' })
  beltRankId?: string | null;

  @ApiPropertyOptional({
    type: [String],
    example: ['HLV Quốc gia Taekwondo', 'Trọng tài cấp 1'],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  certificates?: string[];

  @ApiPropertyOptional({ description: 'UUID chi nhánh công tác' })
  @IsOptional()
  @IsUUID(undefined, { message: 'branchId phải là UUID hợp lệ.' })
  branchId?: string;

  @ApiPropertyOptional({ enum: RecordStatus })
  @IsOptional()
  @IsEnum(RecordStatus, { message: 'Trạng thái HLV không hợp lệ.' })
  status?: RecordStatus;
}

export class ReplaceClassScheduleSlotDto {
  @ApiProperty({ description: 'UUID huấn luyện viên phụ trách ca học' })
  @IsUUID(undefined, { message: 'instructorId phải là UUID hợp lệ.' })
  instructorId: string;

  @ApiProperty({
    example: 2,
    description: 'Thứ trong tuần (1 = Thứ 2 ... 7 = Chủ Nhật)',
  })
  @IsInt({ message: 'Thứ trong tuần phải là số nguyên từ 1 đến 7.' })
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
  roomName?: string | null;
}

export class ReplaceClassSchedulesDto {
  @ApiProperty({
    type: [ReplaceClassScheduleSlotDto],
    description: 'Danh sách ca học hàng tuần mới thay thế toàn bộ lịch cũ',
  })
  @IsArray({ message: 'Danh sách lịch học phải là mảng.' })
  @ArrayMinSize(1, { message: 'Cần có ít nhất 1 ca học trong tuần.' })
  @ValidateNested({ each: true })
  @Type(() => ReplaceClassScheduleSlotDto)
  schedules: ReplaceClassScheduleSlotDto[];
}
