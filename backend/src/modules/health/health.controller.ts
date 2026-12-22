import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  @Get()
  @ApiOperation({ summary: 'Kiểm tra trạng thái hoạt động của dịch vụ Backend' })
  @ApiOkResponse({
    description: 'Dịch vụ đang hoạt động bình thường',
    schema: {
      example: {
        status: 'ok',
        service: 'taekwondo-backend',
        timestamp: '2026-12-22T06:50:00.000Z',
      },
    },
  })
  check() {
    return {
      status: 'ok',
      service: 'taekwondo-backend',
      timestamp: new Date().toISOString(),
    };
  }
}
