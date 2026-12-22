import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BillingCycle, InvoiceType, PaymentMethod } from '@prisma/client';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

export const BILLING_PERIOD_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export class CreateTuitionPlanDto {
  @ApiProperty()
  @IsUUID('4', { message: 'Mã chi nhánh không hợp lệ.' })
  branchId!: string;

  @ApiProperty({ example: 'MONTHLY_3S' })
  @IsString()
  @IsNotEmpty({ message: 'Mã gói học không được để trống.' })
  @MaxLength(32)
  code!: string;

  @ApiProperty({ example: 'Gói Tháng (3 buổi/tuần)' })
  @IsString()
  @IsNotEmpty({ message: 'Tên gói học không được để trống.' })
  @MaxLength(150)
  name!: string;

  @ApiProperty({ enum: BillingCycle })
  @IsEnum(BillingCycle, { message: 'Chu kỳ gói học không hợp lệ.' })
  billingCycle!: BillingCycle;

  @ApiProperty({ example: 500000 })
  @IsInt({ message: 'Đơn giá phải là số nguyên (VND).' })
  @Min(0, { message: 'Đơn giá không được nhỏ hơn 0.' })
  priceVnd!: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateTuitionPlanDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt({ message: 'Đơn giá phải là số nguyên (VND).' })
  @Min(0, { message: 'Đơn giá không được nhỏ hơn 0.' })
  priceVnd?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class AssignSubscriptionDto {
  @ApiProperty()
  @IsUUID('4', { message: 'Mã võ sinh không hợp lệ.' })
  studentId!: string;

  @ApiProperty()
  @IsUUID('4', { message: 'Mã gói học không hợp lệ.' })
  tuitionPlanId!: string;

  @ApiPropertyOptional({ example: '2026-12-01' })
  @IsOptional()
  @IsDateString({}, { message: 'Ngày bắt đầu không đúng định dạng YYYY-MM-DD.' })
  startDate?: string;

  @ApiPropertyOptional({ example: '2027-12-01' })
  @IsOptional()
  @IsDateString({}, { message: 'Ngày kết thúc không đúng định dạng YYYY-MM-DD.' })
  endDate?: string;
}

export class CreateInvoiceDto {
  @ApiProperty()
  @IsUUID('4', { message: 'Mã võ sinh không hợp lệ.' })
  studentId!: string;

  @ApiProperty({ enum: InvoiceType, default: InvoiceType.recurring })
  @IsEnum(InvoiceType, { message: 'Loại hóa đơn không hợp lệ.' })
  invoiceType!: InvoiceType;

  @ApiProperty({ example: '2026-12' })
  @IsString()
  @Matches(BILLING_PERIOD_REGEX, {
    message: 'Kỳ thu phí phải đúng định dạng YYYY-MM (ví dụ 2026-12).',
  })
  billingPeriod!: string;

  @ApiPropertyOptional({ example: 'Võ phục Dobok size M / Phí thi lên đai' })
  @IsOptional()
  @IsString()
  @MaxLength(255, { message: 'Nội dung diễn giải tối đa 255 ký tự.' })
  note?: string;

  @ApiProperty({ example: 500000 })
  @IsInt({ message: 'Học phí phải là số nguyên (VND).' })
  @Min(0, { message: 'Học phí không được nhỏ hơn 0.' })
  subtotalVnd!: number;

  @ApiPropertyOptional({ example: 0, default: 0 })
  @IsOptional()
  @IsInt({ message: 'Số tiền miễn giảm phải là số nguyên (VND).' })
  @Min(0, { message: 'Số tiền miễn giảm không được nhỏ hơn 0.' })
  discountVnd?: number;

  @ApiProperty({ example: '2026-12-10' })
  @IsDateString({}, { message: 'Hạn thanh toán không đúng định dạng YYYY-MM-DD.' })
  dueDate!: string;
}

export class GenerateMonthlyInvoicesDto {
  @ApiProperty({ example: '2026-12' })
  @IsString()
  @Matches(BILLING_PERIOD_REGEX, {
    message: 'Kỳ tháng phải đúng định dạng YYYY-MM (ví dụ 2026-12).',
  })
  billingPeriod!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4', { message: 'Mã chi nhánh không hợp lệ.' })
  branchId?: string;

  @ApiPropertyOptional({ example: '2026-12-10' })
  @IsOptional()
  @IsDateString({}, { message: 'Hạn thanh toán không đúng định dạng YYYY-MM-DD.' })
  dueDate?: string;
}

export class RecordPaymentDto {
  @ApiProperty({ example: 500000 })
  @IsInt({ message: 'Số tiền thanh toán phải là số nguyên (VND).' })
  @Min(1, { message: 'Số tiền thanh toán phải lớn hơn 0.' })
  amountVnd!: number;

  @ApiProperty({ enum: PaymentMethod, example: PaymentMethod.cash })
  @IsEnum(PaymentMethod, { message: 'Phương thức thanh toán không hợp lệ.' })
  method!: PaymentMethod;

  @ApiPropertyOptional({ example: 'CK-20261222-001' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  providerTxId?: string;

  @ApiPropertyOptional({ example: '2026-12-22T10:30:00.000Z' })
  @IsOptional()
  @IsDateString({}, { message: 'Thời gian thanh toán không hợp lệ.' })
  paidAt?: string;
}
