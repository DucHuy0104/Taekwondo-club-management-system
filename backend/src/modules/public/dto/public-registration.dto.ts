import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Gender } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

export type PublicRegistrationType = 'trial' | 'enroll';

export class PublicRegistrationDto {
  @ApiProperty({ description: 'UUID chi nhánh đăng ký học' })
  @IsUUID(undefined, { message: 'branchId phải là UUID hợp lệ.' })
  branchId: string;

  @ApiProperty({
    enum: ['trial', 'enroll'],
    example: 'trial',
    description: 'Loại đăng ký: tập thử (trial) hoặc đăng ký học chính thức (enroll)',
  })
  @IsIn(['trial', 'enroll'], {
    message: 'Loại đăng ký chỉ chấp nhận trial hoặc enroll.',
  })
  registrationType: PublicRegistrationType;

  @ApiProperty({ example: 'Nguyễn Minh An' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập họ tên võ sinh.' })
  @MaxLength(150)
  fullName: string;

  @ApiProperty({ example: '2016-05-20', description: 'Ngày sinh YYYY-MM-DD' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'Ngày sinh phải theo định dạng YYYY-MM-DD.',
  })
  dateOfBirth: string;

  @ApiProperty({ enum: Gender, example: Gender.male })
  @IsEnum(Gender, { message: 'Giới tính không hợp lệ.' })
  gender: Gender;

  @ApiProperty({ example: '0901234567' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập số điện thoại liên hệ.' })
  @Matches(/^[0-9+\-\s().]{8,20}$/, {
    message: 'Số điện thoại liên hệ không đúng định dạng (8-20 ký tự).',
  })
  @MaxLength(32)
  phone: string;

  @ApiPropertyOptional({ example: 'Nguyễn Văn Hùng' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || undefined : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(150)
  guardianName?: string;

  @ApiPropertyOptional({ example: '0909888777' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || undefined : value,
  )
  @IsOptional()
  @IsString()
  @Matches(/^[0-9+\-\s().]{8,20}$/, {
    message: 'Số điện thoại phụ huynh không đúng định dạng (8-20 ký tự).',
  })
  @MaxLength(32)
  guardianPhone?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  guardianConsentConfirmed?: boolean;

  @ApiPropertyOptional({ description: 'UUID lớp học mong muốn (không bắt buộc)' })
  @Transform(({ value }) =>
    typeof value === 'string' && value.trim() === '' ? undefined : value,
  )
  @IsOptional()
  @IsUUID(undefined, { message: 'desiredClassId phải là UUID hợp lệ.' })
  desiredClassId?: string;

  @ApiPropertyOptional({ example: 'Không có tiền sử chấn thương' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  healthNote?: string;
}
