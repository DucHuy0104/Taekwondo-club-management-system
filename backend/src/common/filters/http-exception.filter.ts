import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

interface ErrorResponseBody {
  code: string;
  message: string;
  details: unknown[];
}

@Catch()
export class GlobalHttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalHttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<Request>();
    const response = ctx.getResponse<Response>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let body: ErrorResponseBody = {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.',
      details: [],
    };

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();

      if (typeof res === 'string') {
        body = {
          code: HttpStatus[status] || 'HTTP_ERROR',
          message: res,
          details: [],
        };
      } else if (typeof res === 'object' && res !== null) {
        const record = res as Record<string, unknown>;
        const rawMessage = record.message;
        const message = Array.isArray(rawMessage)
          ? 'Dữ liệu đầu vào không hợp lệ.'
          : typeof rawMessage === 'string'
            ? rawMessage
            : 'Yêu cầu không hợp lệ.';

        body = {
          code:
            typeof record.code === 'string'
              ? record.code
              : HttpStatus[status] || 'HTTP_ERROR',
          message,
          details: Array.isArray(rawMessage)
            ? rawMessage
            : Array.isArray(record.details)
              ? record.details
              : [],
        };
      }
    } else if (this.isPrismaKnownError(exception)) {
      if (exception.code === 'P2002') {
        status = HttpStatus.CONFLICT;
        body = {
          code: 'CONFLICT',
          message: 'Dữ liệu đã tồn tại trong hệ thống.',
          details: [],
        };
      } else if (exception.code === 'P2003') {
        status = HttpStatus.BAD_REQUEST;
        body = {
          code: 'INVALID_REFERENCE',
          message: 'Dữ liệu tham chiếu không hợp lệ hoặc không tồn tại.',
          details: [],
        };
      } else if (exception.code === 'P2025') {
        status = HttpStatus.NOT_FOUND;
        body = {
          code: 'NOT_FOUND',
          message: 'Không tìm thấy dữ liệu yêu cầu.',
          details: [],
        };
      } else {
        this.logger.error(
          `Prisma error ${exception.code} on ${request?.method ?? 'UNKNOWN'} ${request?.url ?? ''}`,
        );
      }
    } else {
      const errMessage =
        exception instanceof Error ? exception.message : String(exception);
      this.logger.error(
        `Unhandled error on ${request?.method ?? 'UNKNOWN'} ${request?.url ?? ''}: ${errMessage}`,
      );
    }

    response.status(status).json(body);
  }

  private isPrismaKnownError(
    exception: unknown,
  ): exception is { code: string; name?: string } {
    if (!exception || typeof exception !== 'object') return false;
    const rec = exception as Record<string, unknown>;
    return (
      typeof rec.code === 'string' &&
      /^P2\d{3}$/.test(rec.code)
    );
  }
}
