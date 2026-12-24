import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import {
  AuthenticatedUser,
  RoleCode,
} from '../identity-access/constants/roles.enum';
import { CurrentUser } from '../identity-access/decorators/current-user.decorator';
import { Roles } from '../identity-access/decorators/roles.decorator';
import { JwtAuthGuard } from '../identity-access/guards/jwt-auth.guard';
import { RolesGuard } from '../identity-access/guards/roles.guard';
import {
  CreateBranchDto,
  UpdateBranchDto,
  UpdateSettingsDto,
} from './dto/settings.dto';
import { SettingsService } from './settings.service';

@ApiTags('System Settings & Branches')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(RoleCode.ADMIN)
@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  @ApiOperation({
    summary: 'Lấy danh sách chi nhánh và 6 cấu hình toàn hệ thống (FR-03)',
  })
  getAll() {
    return this.settingsService.getAll();
  }

  @Patch()
  @ApiOperation({
    summary: 'Cập nhật các khóa cấu hình hệ thống theo allowlist (FR-03)',
  })
  updateSettings(
    @Body() dto: UpdateSettingsDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.settingsService.updateSettings(dto, actor, req.ip);
  }

  @Post('branches')
  @ApiOperation({ summary: 'Tạo chi nhánh mới (chỉ Admin - FR-03)' })
  createBranch(
    @Body() dto: CreateBranchDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.settingsService.createBranch(dto, actor, req.ip);
  }

  @Patch('branches/:id')
  @ApiOperation({ summary: 'Cập nhật thông tin chi nhánh (chỉ Admin - FR-03)' })
  updateBranch(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBranchDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.settingsService.updateBranch(id, dto, actor, req.ip);
  }
}
