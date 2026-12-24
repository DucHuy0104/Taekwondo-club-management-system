import { ConfigService } from '@nestjs/config';

export type JwtSecretKey = 'JWT_ACCESS_SECRET' | 'JWT_REFRESH_SECRET';

const DEV_FALLBACKS: Record<JwtSecretKey, string> = {
  JWT_ACCESS_SECRET: 'dev_access_secret_do_not_use_in_prod',
  JWT_REFRESH_SECRET: 'dev_refresh_secret_do_not_use_in_prod',
};

const MIN_PRODUCTION_SECRET_LENGTH = 16;

export function resolveJwtSecret(
  configService: ConfigService,
  key: JwtSecretKey,
): string {
  const configured = configService.get<string>(key)?.trim();
  const nodeEnv = (
    configService.get<string>('NODE_ENV') ||
    process.env.NODE_ENV ||
    'development'
  ).trim();

  if (nodeEnv === 'production') {
    if (!configured || configured.length < MIN_PRODUCTION_SECRET_LENGTH) {
      throw new Error(
        `[Security] ${key} must be configured with at least ${MIN_PRODUCTION_SECRET_LENGTH} characters when NODE_ENV=production.`,
      );
    }
    return configured;
  }

  return configured || DEV_FALLBACKS[key];
}
