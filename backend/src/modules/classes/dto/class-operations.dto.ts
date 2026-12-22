import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ClassStatus, SessionStatus } from '@prisma/client';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class UpdateClassDto {
  @ApiPropertyOptional({ example: 'Lớp Thiếu Nhi Nâng Cao' })
  @IsOptional()
  @IsString()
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
