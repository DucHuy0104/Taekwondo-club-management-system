import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class RefreshTokenDto {
  @ApiPropertyOptional({
    description: 'Refresh token (không bắt buộc nếu gửi qua HttpOnly cookie)',
  })
  @IsOptional()
  @IsString()
  refreshToken?: string;
}
