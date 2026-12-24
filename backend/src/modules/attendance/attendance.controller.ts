import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { SessionStatus } from '@prisma/client';
import { Request } from 'express';
import {
  AuthenticatedUser,
  RoleCode,
} from '../identity-access/constants/roles.enum';
import { CurrentUser } from '../identity-access/decorators/current-user.decorator';
import { Roles } from '../identity-access/decorators/roles.decorator';
import { JwtAuthGuard } from '../identity-access/guards/jwt-auth.guard';
import { RolesGuard } from '../identity-access/guards/roles.guard';
import { AttendanceService } from './attendance.service';
import {
  LateCheckInDto,
  SaveSessionAttendanceDto,
} from './dto/attendance.dto';

@ApiTags('Attendance & Absence Alerts')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('attendance')
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @Get('sessions')
  @Roles(RoleCode.ADMIN, RoleCode.INSTRUCTOR)
  @ApiOperation({
    summary: 'Danh sách buổi học để điểm danh theo phạm vi phân quyền (FR-13)',
  })
  @ApiQuery({ name: 'classId', required: false })
  @ApiQuery({ name: 'branchId', required: false })
  @ApiQuery({ name: 'fromDate', required: false, example: '2026-12-01' })
  @ApiQuery({ name: 'toDate', required: false, example: '2026-12-31' })
  @ApiQuery({ name: 'status', required: false, enum: SessionStatus })
  listSessions(
    @CurrentUser() actor: AuthenticatedUser,
    @Query('classId') classId?: string,
    @Query('branchId') branchId?: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('status') status?: SessionStatus,
  ) {
    return this.attendanceService.listSessions(actor, {
      classId,
      branchId,
      fromDate,
      toDate,
      status,
    });
  }

  @Get('sessions/:sessionId')
  @Roles(RoleCode.ADMIN, RoleCode.INSTRUCTOR)
  @ApiOperation({
    summary:
      'Chi tiết buổi học, danh sách võ sinh và chuỗi vắng liên tiếp hiện tại (FR-13, UC-04)',
  })
  getSessionDetail(
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.attendanceService.getSessionDetail(sessionId, actor);
  }

  @Put('sessions/:sessionId/records')
  @HttpCode(HttpStatus.OK)
  @Roles(RoleCode.ADMIN, RoleCode.INSTRUCTOR)
  @ApiOperation({
    summary:
      'Lưu / cập nhật điểm danh buổi học và kích hoạt cảnh báo vắng liên tiếp (FR-13, FR-14, BR-01)',
  })
  saveSessionRecords(
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body() dto: SaveSessionAttendanceDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.attendanceService.saveSessionRecords(
      sessionId,
      dto,
      actor,
      req.ip,
    );
  }

  @Post('sessions/:sessionId/late-checkin')
  @HttpCode(HttpStatus.OK)
  @Roles(RoleCode.ADMIN, RoleCode.INSTRUCTOR)
  @ApiOperation({
    summary:
      'Điểm danh bù 1 chạm cho học viên đi trễ, tự động lưu thời điểm vào sân (CR-03)',
  })
  recordLateCheckIn(
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body() dto: LateCheckInDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.attendanceService.recordLateCheckIn(
      sessionId,
      dto,
      actor,
      req.ip,
    );
  }

  @Get('students/:studentId')
  @Roles(RoleCode.ADMIN, RoleCode.INSTRUCTOR, RoleCode.PARENT, RoleCode.STUDENT)
  @ApiOperation({
    summary:
      'Lịch sử điểm danh & thống kê chuyên cần của một võ sinh (kiểm tra IDOR - BR-07)',
  })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'pageSize', required: false })
  @ApiQuery({ name: 'classId', required: false })
  @ApiQuery({ name: 'fromDate', required: false, example: '2026-12-01' })
  @ApiQuery({ name: 'toDate', required: false, example: '2026-12-31' })
  getStudentAttendanceHistory(
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('classId') classId?: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return this.attendanceService.getStudentAttendanceHistory(studentId, actor, {
      page: page ? Number(page) : 1,
      pageSize: pageSize ? Number(pageSize) : 20,
      classId,
      fromDate,
      toDate,
    });
  }

  @Get('alerts')
  @Roles(RoleCode.ADMIN, RoleCode.INSTRUCTOR)
  @ApiOperation({
    summary:
      'Danh sách võ sinh vượt ngưỡng vắng liên tiếp và lịch sử cảnh báo gần nhất (FR-14, BR-01)',
  })
  @ApiQuery({ name: 'classId', required: false })
  @ApiQuery({ name: 'branchId', required: false })
  getAbsenceAlerts(
    @CurrentUser() actor: AuthenticatedUser,
    @Query('classId') classId?: string,
    @Query('branchId') branchId?: string,
  ) {
    return this.attendanceService.getAbsenceAlerts(actor, {
      classId,
      branchId,
    });
  }
}
