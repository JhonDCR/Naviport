import { ConfigService } from '@nestjs/config';
import { getOptionalSecretEnv, getRequiredEnv } from './env.config';

describe('env.config', () => {
  it('returns trimmed values for required env vars when configured', () => {
    const config = new ConfigService({
      JWT_SECRET: '  my-jwt-secret  ',
      MONGO_URI: 'mongodb://localhost:27017/naviport',
    });

    expect(getRequiredEnv(config, 'JWT_SECRET')).toBe('my-jwt-secret');
    expect(getRequiredEnv(config, 'MONGO_URI')).toBe(
      'mongodb://localhost:27017/naviport',
    );
  });

  it('throws clear error when required env vars are missing or blank', () => {
    const config = new ConfigService({ JWT_SECRET: '   ' });

    expect(() => getRequiredEnv(config, 'JWT_SECRET')).toThrow(
      'Variable de entorno obligatoria no configurada: JWT_SECRET',
    );
    expect(() => getRequiredEnv(config, 'MONGO_URI')).toThrow(
      'Variable de entorno obligatoria no configurada: MONGO_URI',
    );
  });

  it('returns undefined for REDIS_PASSWORD outside production when unset and throws in production', () => {
    const devConfig = new ConfigService({ NODE_ENV: 'test' });
    expect(getOptionalSecretEnv(devConfig, 'REDIS_PASSWORD')).toBeUndefined();

    const prodMissingConfig = new ConfigService({ NODE_ENV: 'production' });
    expect(() =>
      getOptionalSecretEnv(prodMissingConfig, 'REDIS_PASSWORD'),
    ).toThrow(
      'Variable de entorno obligatoria no configurada en producción: REDIS_PASSWORD',
    );

    const prodConfig = new ConfigService({
      NODE_ENV: 'production',
      REDIS_PASSWORD: 'prod-redis-pass',
    });
    expect(getOptionalSecretEnv(prodConfig, 'REDIS_PASSWORD')).toBe(
      'prod-redis-pass',
    );
  });
});
