import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { PublicRegistrationDto } from './dto/public-registration.dto';
import { PublicService } from './public.service';

@ApiTags('Public Portal (No Auth)')
@Controller('public')
export class PublicController {
  constructor(private readonly publicService: PublicService) {}

  @Get('catalog')
  @ApiOperation({
    summary:
      'Danh mục công khai chi nhánh, lịch lớp đang mở và gói học phí (FR-07 — không lộ PII)',
  })
  getCatalog() {
    return this.publicService.getCatalog();
  }

  @Post('registrations')
  @ApiOperation({
    summary:
      'Gửi đơn đăng ký tập thử hoặc đăng ký học trực tuyến (FR-07 — có rate limit theo IP)',
  })
  submitRegistration(
    @Body() dto: PublicRegistrationDto,
    @Req() req: Request,
  ) {
    return this.publicService.submitRegistration(dto, req.ip);
  }
}
