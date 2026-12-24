import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../../prisma/prisma.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({
    summary: 'Kiểm tra trạng thái hoạt động của dịch vụ Backend và kết nối CSDL (NFR-08)',
  })
  @ApiOkResponse({
    description: 'Dịch vụ và cơ sở dữ liệu đang hoạt động bình thường',
    schema: {
      example: {
        status: 'ok',
        service: 'taekwondo-backend',
        timestamp: '2026-12-24T08:00:00.000Z',
        checks: {
          database: 'up',
        },
      },
    },
  })
  async check() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException({
        code: 'SERVICE_UNAVAILABLE',
        message: 'Cơ sở dữ liệu hiện không khả dụng.',
        details: [{ database: 'down' }],
      });
    }

    return {
      status: 'ok',
      service: 'taekwondo-backend',
      timestamp: new Date().toISOString(),
      checks: {
        database: 'up',
      },
    };
  }
}
