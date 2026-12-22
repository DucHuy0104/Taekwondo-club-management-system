import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { InvoiceStatus } from '@prisma/client';
import { Request } from 'express';
import {
  AuthenticatedUser,
  RoleCode,
} from '../identity-access/constants/roles.enum';
import { CurrentUser } from '../identity-access/decorators/current-user.decorator';
import { Roles } from '../identity-access/decorators/roles.decorator';
import { JwtAuthGuard } from '../identity-access/guards/jwt-auth.guard';
import { RolesGuard } from '../identity-access/guards/roles.guard';
import { BillingService } from './billing.service';
import {
  AssignSubscriptionDto,
  CreateInvoiceDto,
  CreateTuitionPlanDto,
  GenerateMonthlyInvoicesDto,
  RecordPaymentDto,
  UpdateTuitionPlanDto,
} from './dto/billing.dto';

@ApiTags('Billing & Monthly Accounting')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('billing')
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Get('plans')
  @Roles(RoleCode.ADMIN, RoleCode.PARENT, RoleCode.STUDENT)
  @ApiOperation({ summary: 'Danh sách gói học phí (FR-15)' })
  @ApiQuery({ name: 'branchId', required: false })
  @ApiQuery({ name: 'activeOnly', required: false, type: Boolean })
  listPlans(
    @Query('branchId') branchId?: string,
    @Query('activeOnly') activeOnly?: string,
  ) {
    return this.billingService.listPlans(branchId, activeOnly === 'true');
  }

  @Post('plans')
  @Roles(RoleCode.ADMIN)
  @ApiOperation({ summary: 'Tạo gói học phí mới — Chủ CLB (FR-15, CR-01)' })
  createPlan(
    @Body() dto: CreateTuitionPlanDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.billingService.createPlan(dto, actor, req.ip);
  }

  @Patch('plans/:id')
  @Roles(RoleCode.ADMIN)
  @ApiOperation({ summary: 'Cập nhật gói học phí — Chủ CLB (FR-15)' })
  updatePlan(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTuitionPlanDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.billingService.updatePlan(id, dto, actor, req.ip);
  }

  @Get('subscriptions')
  @Roles(RoleCode.ADMIN)
  @ApiOperation({ summary: 'Danh sách võ sinh đang gán gói học phí' })
  @ApiQuery({ name: 'branchId', required: false })
  @ApiQuery({ name: 'studentId', required: false })
  listSubscriptions(
    @Query('branchId') branchId?: string,
    @Query('studentId') studentId?: string,
  ) {
    return this.billingService.listSubscriptions(branchId, studentId);
  }

  @Post('subscriptions')
  @Roles(RoleCode.ADMIN)
  @ApiOperation({ summary: 'Gán gói học phí cho võ sinh — Chủ CLB (FR-15)' })
  assignSubscription(
    @Body() dto: AssignSubscriptionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.billingService.assignSubscription(dto, actor, req.ip);
  }

  @Get('invoices')
  @Roles(RoleCode.ADMIN, RoleCode.PARENT, RoleCode.STUDENT)
  @ApiOperation({ summary: 'Danh sách hóa đơn học phí theo phạm vi phân quyền (FR-16)' })
  @ApiQuery({ name: 'billingPeriod', required: false, example: '2026-12' })
  @ApiQuery({ name: 'branchId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: InvoiceStatus })
  @ApiQuery({ name: 'studentId', required: false })
  listInvoices(
    @CurrentUser() actor: AuthenticatedUser,
    @Query('billingPeriod') billingPeriod?: string,
    @Query('branchId') branchId?: string,
    @Query('status') status?: InvoiceStatus,
    @Query('studentId') studentId?: string,
  ) {
    return this.billingService.listInvoices(actor, {
      billingPeriod,
      branchId,
      status,
      studentId,
    });
  }

  @Post('invoices')
  @Roles(RoleCode.ADMIN)
  @ApiOperation({ summary: 'Tạo hóa đơn học phí lẻ (recurring / one-off) — Chủ CLB (FR-16)' })
  createInvoice(
    @Body() dto: CreateInvoiceDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.billingService.createInvoice(dto, actor, req.ip);
  }

  @Post('invoices/generate-monthly')
  @HttpCode(HttpStatus.OK)
  @Roles(RoleCode.ADMIN)
  @ApiOperation({
    summary:
      'Phát hành hàng loạt hóa đơn định kỳ theo tháng (idempotent, bỏ qua bảo lưu/lưu trữ — BR-02, BR-13)',
  })
  generateMonthlyInvoices(
    @Body() dto: GenerateMonthlyInvoicesDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.billingService.generateMonthlyInvoices(dto, actor, req.ip);
  }

  @Post('invoices/:id/void')
  @HttpCode(HttpStatus.OK)
  @Roles(RoleCode.ADMIN)
  @ApiOperation({ summary: 'Hủy hóa đơn chưa ghi nhận thanh toán — Chủ CLB' })
  voidInvoice(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.billingService.voidInvoice(id, actor, req.ip);
  }

  @Post('invoices/:id/payments')
  @Roles(RoleCode.ADMIN)
  @ApiOperation({
    summary:
      'Ghi nhận thanh toán tiền mặt / chuyển khoản cho hóa đơn (chặn thu vượt nợ — FR-17, BR-14)',
  })
  recordPayment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordPaymentDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.billingService.recordPayment(id, dto, actor, req.ip);
  }

  @Get('accounting/monthly')
  @Roles(RoleCode.ADMIN)
  @ApiOperation({
    summary:
      'Kế toán tổng hợp khoản thu, dòng tiền thực thu & công nợ theo tháng — Chủ CLB (FR-22, CR-01, UC-07)',
  })
  @ApiQuery({ name: 'month', required: false, example: '2026-12' })
  @ApiQuery({ name: 'branchId', required: false })
  getMonthlyAccountingSummary(
    @Query('month') month?: string,
    @Query('branchId') branchId?: string,
  ) {
    return this.billingService.getMonthlyAccountingSummary(month, branchId);
  }
}
