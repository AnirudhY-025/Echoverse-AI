import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/all-exceptions.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);

  app.enableCors({ origin: config.get<string>('app.webOrigin'), credentials: true });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useGlobalFilters(new AllExceptionsFilter());

  const port = config.get<number>('app.port') ?? 4000;
  await app.listen(port);
  Logger.log(`EchoVerse AI API listening on :${port}`, 'Bootstrap');
  Logger.log(`Agent Monitor WebSocket namespace: /agent-monitor`, 'Bootstrap');
}

bootstrap();
