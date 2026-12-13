/** Writes packages/contracts/openapi.json so the Flutter client can be generated from it. */
import 'reflect-metadata';
import { writeFileSync } from 'fs';
import { join } from 'path';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { buildOpenApi, configureApp } from './app.setup';

async function run(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: false });
  configureApp(app);
  const doc = buildOpenApi(app);
  const out = join(__dirname, '..', '..', '..', 'packages', 'contracts', 'openapi.json');
  writeFileSync(out, JSON.stringify(doc, null, 2) + '\n');
  await app.close();
  console.log(`Wrote ${out}`);
}

void run();
