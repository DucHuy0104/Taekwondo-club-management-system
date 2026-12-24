import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

interface AttemptRecord {
  count: number;
  resetAt: number;
}

@Injectable()
export class LoginRateLimiterService {
  private readonly attempts = new Map<string, AttemptRecord>();
  private readonly maxAttempts = 5;
  private readonly windowMs = 15 * 60 * 1000;
  private readonly maxTrackedKeys = 10_000;

  assertAllowed(key: string): void {
    const now = Date.now();
    const record = this.attempts.get(key);

    if (!record) {
      return;
    }

    if (now >= record.resetAt) {
      this.attempts.delete(key);
      return;
    }

    if (record.count >= this.maxAttempts) {
      throw new HttpException(
        {
          code: 'TOO_MANY_LOGIN_ATTEMPTS',
          message:
            'Bạn đã nhập sai quá số lần cho phép. Vui lòng thử lại sau 15 phút.',
          details: [],
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  recordFailure(key: string): void {
    const now = Date.now();
    this.pruneExpired(now);

    const record = this.attempts.get(key);

    if (!record || now >= record.resetAt) {
      if (!record && this.attempts.size >= this.maxTrackedKeys) {
        const oldestKey = this.attempts.keys().next().value;
        if (oldestKey) {
          this.attempts.delete(oldestKey);
        }
      }
      this.attempts.set(key, { count: 1, resetAt: now + this.windowMs });
      return;
    }

    record.count += 1;
    this.attempts.set(key, record);
  }

  reset(key: string): void {
    this.attempts.delete(key);
  }

  private pruneExpired(now: number): void {
    if (this.attempts.size < 500) return;
    for (const [key, entry] of this.attempts.entries()) {
      if (now >= entry.resetAt) {
        this.attempts.delete(key);
      }
    }
  }
}
