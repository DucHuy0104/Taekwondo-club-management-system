import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

interface AttemptRecord {
  count: number;
  resetAt: number;
}

@Injectable()
export class PublicRegistrationRateLimiterService {
  private readonly attempts = new Map<string, AttemptRecord>();
  private readonly maxAttempts = 10;
  private readonly windowMs = 15 * 60 * 1000;
  private readonly maxTrackedKeys = 10_000;

  assertAllowedAndConsume(ip: string): void {
    const key = ip?.trim() || 'unknown';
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

    if (record.count >= this.maxAttempts) {
      throw new HttpException(
        {
          code: 'PUBLIC_REGISTRATION_RATE_LIMITED',
          message:
            'Bạn đã gửi quá nhiều yêu cầu đăng ký trong thời gian ngắn. Vui lòng thử lại sau 15 phút.',
          details: [],
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    record.count += 1;
    this.attempts.set(key, record);
  }

  reset(ip?: string): void {
    if (ip) {
      this.attempts.delete(ip);
    } else {
      this.attempts.clear();
    }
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
