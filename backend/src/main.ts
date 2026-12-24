import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { GlobalHttpExceptionFilter } from './common/filters/http-exception.filter';
import { BigIntSerializerInterceptor } from './common/interceptors/bigint-serializer.interceptor';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Respect X-Forwarded-For behind Nginx / VPS reverse proxy (GAP-05)
  const httpAdapter = app.getHttpAdapter().getInstance() as {
    set?: (setting: string, val: unknown) => void;
  };
  httpAdapter.set?.('trust proxy', 1);

  app.use(cookieParser());
  app.setGlobalPrefix('api/v1');

  app.enableCors({
    origin: process.env.CORS_ORIGIN?.split(',') || ['http://localhost:3000'],
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.useGlobalFilters(new GlobalHttpExceptionFilter());
  app.useGlobalInterceptors(new BigIntSerializerInterceptor());

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Taekwondo Club Management API')
    .setDescription('Tài liệu hợp đồng OpenAPI — Hệ thống Quản lý CLB Taekwondo (Pha 1 MVP)')
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  const port = Number(process.env.PORT || 4000);
  await app.listen(port);
}

void bootstrap();
