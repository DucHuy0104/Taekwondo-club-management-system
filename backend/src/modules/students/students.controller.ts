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
import { StudentStatus } from '@prisma/client';
import { Request } from 'express';
import {
  AuthenticatedUser,
  RoleCode,
} from '../identity-access/constants/roles.enum';
import { CurrentUser } from '../identity-access/decorators/current-user.decorator';
import { Roles } from '../identity-access/decorators/roles.decorator';
import { JwtAuthGuard } from '../identity-access/guards/jwt-auth.guard';
import { RolesGuard } from '../identity-access/guards/roles.guard';
import { CreateStudentDto } from './dto/create-student.dto';
import { ProvisionStudentAccountDto } from './dto/family.dto';
import { UpdateStudentDto } from './dto/update-student.dto';
import { StudentsService } from './students.service';

@ApiTags('Students')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('students')
export class StudentsController {
  constructor(private readonly studentsService: StudentsService) {}

  @Get('meta/catalog')
  @ApiOperation({
    summary: 'Lấy danh mục chi nhánh, cấp đai và ngưỡng tuổi cấu hình (BR-04)',
  })
  getCatalog() {
    return this.studentsService.getCatalog();
  }

  @Get('summary')
  @Roles(RoleCode.ADMIN, RoleCode.INSTRUCTOR, RoleCode.PARENT, RoleCode.STUDENT)
  @ApiOperation({
    summary:
      'Tổng hợp sĩ số theo trạng thái và phân bố cấp đai theo phạm vi phân quyền (BR-07, GAP-03)',
  })
  @ApiQuery({ name: 'branchId', required: false })
  getSummary(
    @CurrentUser() actor: AuthenticatedUser,
    @Query('branchId') branchId?: string,
  ) {
    return this.studentsService.getSummary(actor, branchId);
  }

  @Get()
  @Roles(RoleCode.ADMIN, RoleCode.INSTRUCTOR, RoleCode.PARENT, RoleCode.STUDENT)
  @ApiOperation({ summary: 'Danh sách võ sinh theo phạm vi phân quyền (BR-07)' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'status', required: false, enum: StudentStatus })
  @ApiQuery({ name: 'branchId', required: false })
  list(
    @CurrentUser() actor: AuthenticatedUser,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('search') search?: string,
    @Query('status') status?: StudentStatus,
    @Query('branchId') branchId?: string,
  ) {
    return this.studentsService.list(actor, {
      page: page ? Number(page) : 1,
      pageSize: pageSize ? Number(pageSize) : 20,
      search,
      status,
      branchId,
    });
  }

  @Get(':id')
  @Roles(RoleCode.ADMIN, RoleCode.INSTRUCTOR, RoleCode.PARENT, RoleCode.STUDENT)
  @ApiOperation({ summary: 'Chi tiết hồ sơ võ sinh (kiểm tra phạm vi IDOR)' })
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.studentsService.findOne(id, actor);
  }

  @Post()
  @Roles(RoleCode.ADMIN)
  @ApiOperation({
    summary: 'Tiếp nhận & tạo hồ sơ võ sinh mới — Chủ CLB (BR-04, CR-01)',
  })
  create(
    @Body() dto: CreateStudentDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.studentsService.create(dto, actor, req.ip);
  }

  @Patch(':id')
  @Roles(RoleCode.ADMIN)
  @ApiOperation({
    summary: 'Cập nhật / duyệt hồ sơ võ sinh — chỉ Chủ CLB (BR-08, CR-01)',
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStudentDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.studentsService.update(id, dto, actor, req.ip);
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @Roles(RoleCode.ADMIN)
  @ApiOperation({
    summary: 'Lưu trữ hồ sơ võ sinh khi nghỉ học (soft-delete, không xóa cứng - BR-05)',
  })
  archive(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.studentsService.archive(id, actor, req.ip);
  }

  @Post(':id/account')
  @Roles(RoleCode.ADMIN)
  @ApiOperation({
    summary:
      'Cấp tài khoản đăng nhập độc lập (STUDENT) cho võ sinh đủ tuổi tối thiểu (FR-06, BR-04)',
  })
  provisionAccount(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ProvisionStudentAccountDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.studentsService.provisionAccount(id, dto, actor, req.ip);
  }
}
