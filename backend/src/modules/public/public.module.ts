import { Module } from '@nestjs/common';
import { PublicController } from './public.controller';
import { PublicRegistrationRateLimiterService } from './public-registration-rate-limiter.service';
import { PublicService } from './public.service';

@Module({
  controllers: [PublicController],
  providers: [PublicService, PublicRegistrationRateLimiterService],
  exports: [PublicService],
})
export class PublicModule {}
