import { ConfigService } from '@nestjs/config';

export type RequiredSecretEnvKey = 'MONGO_URI' | 'JWT_SECRET';
export type OptionalSecretEnvKey = 'REDIS_PASSWORD';

export function getRequiredEnv(
  configService: ConfigService,
  key: RequiredSecretEnvKey,
): string {
  const value = configService.get<string>(key)?.trim();
  if (value) {
    return value;
  }

  throw new Error(
    `Variable de entorno obligatoria no configurada: ${key}. Defínela en el entorno o en el archivo .env.`,
  );
}

export function getOptionalSecretEnv(
  configService: ConfigService,
  key: OptionalSecretEnvKey,
): string | undefined {
  const value = configService.get<string>(key)?.trim();
  if (value) {
    return value;
  }

  const nodeEnv = configService.get<string>('NODE_ENV') ?? process.env.NODE_ENV;
  if (nodeEnv === 'production') {
    throw new Error(
      `Variable de entorno obligatoria no configurada en producción: ${key}.`,
    );
  }

  return undefined;
}
