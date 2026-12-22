import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { RoleCode } from '../identity-access/constants/roles.enum';
import { Roles } from '../identity-access/decorators/roles.decorator';
import { JwtAuthGuard } from '../identity-access/guards/jwt-auth.guard';
import { RolesGuard } from '../identity-access/guards/roles.guard';
import { AuditService } from './audit.service';

@ApiTags('Audit Logs')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('audit-logs')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @Roles(RoleCode.ADMIN)
  @ApiOperation({ summary: 'Tra cứu nhật ký hệ thống Audit Log (chỉ Admin)' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'pageSize', required: false, example: 20 })
  @ApiQuery({ name: 'entityType', required: false, example: 'user' })
  @ApiQuery({ name: 'action', required: false, example: 'USER_CREATED' })
  list(
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('entityType') entityType?: string,
    @Query('action') action?: string,
  ) {
    return this.auditService.list({
      page: page ? Number(page) : 1,
      pageSize: pageSize ? Number(pageSize) : 20,
      entityType,
      action,
    });
  }
}
