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
import { ClassStatus } from '@prisma/client';
import { Request } from 'express';
import {
  AuthenticatedUser,
  RoleCode,
} from '../identity-access/constants/roles.enum';
import { CurrentUser } from '../identity-access/decorators/current-user.decorator';
import { Roles } from '../identity-access/decorators/roles.decorator';
import { JwtAuthGuard } from '../identity-access/guards/jwt-auth.guard';
import { RolesGuard } from '../identity-access/guards/roles.guard';
import { ClassesService } from './classes.service';
import {
  EnrollStudentDto,
  GenerateSessionsDto,
  TransferStudentDto,
  UpdateClassDto,
  UpdateSessionDto,
} from './dto/class-operations.dto';
import { CreateClassDto } from './dto/create-class.dto';
import { CreateInstructorDto } from './dto/create-instructor.dto';

@ApiTags('Classes & Instructors')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('classes')
export class ClassesController {
  constructor(private readonly classesService: ClassesService) {}

  @Get('instructors')
  @Roles(RoleCode.ADMIN, RoleCode.RECEPTIONIST, RoleCode.INSTRUCTOR)
  @ApiOperation({ summary: 'Danh sách Huấn luyện viên đang hoạt động (FR-09)' })
  listInstructors(@Query('branchId') branchId?: string) {
    return this.classesService.listInstructors(branchId);
  }

  @Post('instructors')
  @Roles(RoleCode.ADMIN)
  @ApiOperation({
    summary: 'Tạo hồ sơ Huấn luyện viên mới (chỉ Admin - BR-08)',
  })
  createInstructor(
    @Body() dto: CreateInstructorDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.classesService.createInstructor(dto, actor, req.ip);
  }

  @Get()
  @Roles(
    RoleCode.ADMIN,
    RoleCode.RECEPTIONIST,
    RoleCode.INSTRUCTOR,
    RoleCode.ACCOUNTANT,
  )
  @ApiOperation({ summary: 'Danh sách lớp học theo chi nhánh & phạm vi (FR-10)' })
  @ApiQuery({ name: 'branchId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: ClassStatus })
  @ApiQuery({ name: 'search', required: false })
  listClasses(
    @CurrentUser() actor: AuthenticatedUser,
    @Query('branchId') branchId?: string,
    @Query('status') status?: ClassStatus,
    @Query('search') search?: string,
  ) {
    return this.classesService.listClasses(actor, { branchId, status, search });
  }

  @Post()
  @Roles(RoleCode.ADMIN, RoleCode.RECEPTIONIST)
  @ApiOperation({
    summary: 'Tạo lớp học mới (không giới hạn số lượng lớp) kèm lịch tuần (FR-10)',
  })
  createClass(
    @Body() dto: CreateClassDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.classesService.createClass(dto, actor, req.ip);
  }

  @Patch(':id')
  @Roles(RoleCode.ADMIN, RoleCode.RECEPTIONIST)
  @ApiOperation({ summary: 'Cập nhật thông tin lớp học' })
  updateClass(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateClassDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.classesService.updateClass(id, dto, actor, req.ip);
  }

  @Get(':id/roster')
  @Roles(RoleCode.ADMIN, RoleCode.RECEPTIONIST, RoleCode.INSTRUCTOR)
  @ApiOperation({ summary: 'Xem danh sách võ sinh đang học và danh sách chờ của lớp' })
  getRoster(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.classesService.getRoster(id, actor);
  }

  @Post(':id/enroll')
  @HttpCode(HttpStatus.OK)
  @Roles(RoleCode.ADMIN, RoleCode.RECEPTIONIST)
  @ApiOperation({
    summary: 'Ghi danh võ sinh vào lớp (tự động vào Waiting List nếu đủ sĩ số - BR-09)',
  })
  enrollStudent(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EnrollStudentDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.classesService.enrollStudent(id, dto, actor, req.ip);
  }

  @Post('transfer')
  @HttpCode(HttpStatus.OK)
  @Roles(RoleCode.ADMIN, RoleCode.RECEPTIONIST)
  @ApiOperation({
    summary: 'Chuyển lớp võ sinh và ghi lịch sử bất biến class_transfer_history (BR-06)',
  })
  transferStudent(
    @Body() dto: TransferStudentDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.classesService.transferStudent(dto, actor, req.ip);
  }

  @Post(':id/waiting-list/:entryId/promote')
  @HttpCode(HttpStatus.OK)
  @Roles(RoleCode.ADMIN, RoleCode.RECEPTIONIST)
  @ApiOperation({
    summary: 'Đưa võ sinh từ Danh sách chờ vào lớp khi có suất trống',
  })
  promoteFromWaitingList(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('entryId', ParseUUIDPipe) entryId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.classesService.promoteFromWaitingList(id, entryId, actor, req.ip);
  }

  @Get(':id/sessions')
  @Roles(RoleCode.ADMIN, RoleCode.RECEPTIONIST, RoleCode.INSTRUCTOR)
  @ApiOperation({ summary: 'Danh sách buổi học (Sessions) của lớp' })
  listSessions(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.classesService.listSessions(id, actor);
  }

  @Post(':id/sessions/generate')
  @HttpCode(HttpStatus.OK)
  @Roles(RoleCode.ADMIN, RoleCode.RECEPTIONIST)
  @ApiOperation({ summary: 'Sinh các buổi học theo lịch tuần của lớp (FR-11)' })
  generateSessions(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GenerateSessionsDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.classesService.generateSessions(id, dto, actor, req.ip);
  }

  @Patch('sessions/:sessionId')
  @Roles(RoleCode.ADMIN, RoleCode.RECEPTIONIST)
  @ApiOperation({ summary: 'Đổi HLV dạy thay hoặc hủy buổi học do CLB (FR-11)' })
  updateSession(
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body() dto: UpdateSessionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.classesService.updateSession(sessionId, dto, actor, req.ip);
  }
}
