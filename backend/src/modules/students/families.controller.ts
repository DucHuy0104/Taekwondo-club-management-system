import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import {
  AuthenticatedUser,
  RoleCode,
} from '../identity-access/constants/roles.enum';
import { CurrentUser } from '../identity-access/decorators/current-user.decorator';
import { Roles } from '../identity-access/decorators/roles.decorator';
import { JwtAuthGuard } from '../identity-access/guards/jwt-auth.guard';
import { RolesGuard } from '../identity-access/guards/roles.guard';
import { CreateFamilyDto, UpdateFamilyDto } from './dto/family.dto';
import { FamiliesService } from './families.service';

@ApiTags('Family Accounts')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(RoleCode.ADMIN)
@Controller('families')
export class FamiliesController {
  constructor(private readonly familiesService: FamiliesService) {}

  @Get()
  @ApiOperation({
    summary: 'Danh sách tài khoản phụ huynh & các con đang liên kết (FR-06)',
  })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'branchId', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'pageSize', required: false })
  list(
    @Query('search') search?: string,
    @Query('branchId') branchId?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.familiesService.list({
      search,
      branchId,
      page: page ? Number(page) : 1,
      pageSize: pageSize ? Number(pageSize) : 20,
    });
  }

  @Post()
  @ApiOperation({
    summary: 'Tạo tài khoản phụ huynh (PARENT) và liên kết học viên (FR-06)',
  })
  create(
    @Body() dto: CreateFamilyDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.familiesService.create(dto, actor, req.ip);
  }

  @Patch(':id')
  @ApiOperation({
    summary:
      'Cập nhật thông tin phụ huynh, trạng thái tài khoản và danh sách con liên kết (FR-06)',
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFamilyDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.familiesService.update(id, dto, actor, req.ip);
  }
}
