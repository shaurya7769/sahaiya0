import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { buildOpenApi, configureApp } from './app.setup';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { cors: { origin: process.env.CORS_ORIGIN?.split(',') ?? true } });
  configureApp(app);
  SwaggerModule.setup('api/docs', app, buildOpenApi(app));
  const port = Number(process.env.PORT ?? 3000);
  const host = process.env.HOST ?? '127.0.0.1';
  await app.listen(port, host);
  console.log(`SAHAIYA API on http://${host}:${port}/api/v1 (docs at /api/docs)`);
}

void bootstrap();
