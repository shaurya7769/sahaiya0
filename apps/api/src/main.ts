import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { buildOpenApi, configureApp } from './app.setup';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { cors: { origin: process.env.CORS_ORIGIN?.split(',') ?? true } });
  configureApp(app);
  SwaggerModule.setup('api/docs', app, buildOpenApi(app));
  // Optional: also serve the app's web build (e.g. WEB_DIR=../mobile/build/web), so one machine
  // gives every device on its network both the app at / and the API at /api/v1.
  if (process.env.WEB_DIR) app.useStaticAssets(process.env.WEB_DIR);
  const port = Number(process.env.PORT ?? 3000);
  const host = process.env.HOST ?? '127.0.0.1';
  await app.listen(port, host);
  console.log(`SAHAIYA API on http://${host}:${port}/api/v1 (docs at /api/docs)`);
}

void bootstrap();
