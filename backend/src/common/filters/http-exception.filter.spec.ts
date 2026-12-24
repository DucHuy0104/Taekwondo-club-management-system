import { ArgumentsHost, HttpStatus } from '@nestjs/common';
import { GlobalHttpExceptionFilter } from './http-exception.filter';

describe('GlobalHttpExceptionFilter (Prisma & Unhandled Error Mapping)', () => {
  const createMockHost = () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({
        getRequest: () => ({ method: 'POST', url: '/api/v1/test' }),
        getResponse: () => ({ status }),
      }),
    } as unknown as ArgumentsHost;
    return { host, status, json };
  };

  it('maps Prisma P2002 unique constraint error to 409 CONFLICT without leaking DB details', () => {
    const filter = new GlobalHttpExceptionFilter();
    const { host, status, json } = createMockHost();

    filter.catch({ code: 'P2002', message: 'Unique constraint failed on ...' }, host);

    expect(status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'CONFLICT',
        details: [],
      }),
    );
  });

  it('maps Prisma P2003 foreign key violation to 400 INVALID_REFERENCE', () => {
    const filter = new GlobalHttpExceptionFilter();
    const { host, status, json } = createMockHost();

    filter.catch({ code: 'P2003' }, host);

    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'INVALID_REFERENCE',
        details: [],
      }),
    );
  });

  it('returns generic 500 INTERNAL_SERVER_ERROR for unhandled errors without leaking stack/message', () => {
    const filter = new GlobalHttpExceptionFilter();
    const { host, status, json } = createMockHost();

    filter.catch(new Error('sensitive SQL detail'), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(json).toHaveBeenCalledWith({
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.',
      details: [],
    });
  });
});
