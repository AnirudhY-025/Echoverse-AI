import { registerAs } from '@nestjs/config';

export default registerAs('app', () => ({
  port: parseInt(process.env.PORT ?? '4000', 10),
  webOrigin: process.env.WEB_ORIGIN ?? 'http://localhost:3000',
  nodeEnv: process.env.NODE_ENV ?? 'development',
}));

export const openaiConfig = registerAs('openai', () => ({
  apiKey: process.env.OPENAI_API_KEY,
  baseUrl: process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1',
  modelUltra: process.env.OPENAI_MODEL_ULTRA ?? 'nvidia/nemotron-3-ultra-550b-a55b:free',
  modelSuper: process.env.OPENAI_MODEL_SUPER ?? 'nvidia/nemotron-3-super-120b-a12b:free',
  modelNano: process.env.OPENAI_MODEL_NANO ?? 'nvidia/nemotron-3-nano-30b-a3b:free',
  modelLite: process.env.OPENAI_MODEL_LITE ?? 'openai/gpt-oss-20b:free',
}));

export const redisConfig = registerAs('redis', () => ({
  host: process.env.REDIS_HOST ?? 'localhost',
  port: parseInt(process.env.REDIS_PORT ?? '6379', 10),
  password: process.env.REDIS_PASSWORD || undefined,
}));
