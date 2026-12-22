import { CallHandler, ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';
import { BigIntSerializerInterceptor } from './bigint-serializer.interceptor';

describe('BigIntSerializerInterceptor (BR-14 VND BigInt JSON safety)', () => {
  it('converts nested BigInt values to strings while keeping Date intact', async () => {
    const interceptor = new BigIntSerializerInterceptor();
    const now = new Date('2026-12-22T00:00:00.000Z');
    const next: CallHandler = {
      handle: () =>
        of({
          id: 'inv-1',
          priceVnd: BigInt(1500000),
          createdAt: now,
          items: [{ amountVnd: BigInt(500000) }],
        }),
    };

    const result = await lastValueFrom(
      interceptor.intercept({} as ExecutionContext, next),
    );

    expect(result).toEqual({
      id: 'inv-1',
      priceVnd: '1500000',
      createdAt: now,
      items: [{ amountVnd: '500000' }],
    });
  });
});
