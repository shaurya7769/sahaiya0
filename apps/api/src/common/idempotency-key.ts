import { BadRequestException, createParamDecorator, ExecutionContext } from '@nestjs/common';

/** Reads the required Idempotency-Key header (8-128 safe characters). */
export const IdempotencyKey = createParamDecorator((_: unknown, ctx: ExecutionContext): string => {
  const key = ctx.switchToHttp().getRequest().header('idempotency-key');
  if (!key || !/^[A-Za-z0-9_.:-]{8,128}$/.test(key)) {
    throw new BadRequestException('Idempotency-Key header is required (8-128 letters, digits, _ . : -)');
  }
  return key;
});
