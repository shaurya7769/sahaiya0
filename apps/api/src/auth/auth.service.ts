import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import * as argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto, RegisterDto, TokenResponse } from './auth.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async register(dto: RegisterDto): Promise<TokenResponse> {
    const passwordHash = await argon2.hash(dto.password, { type: argon2.argon2id });
    try {
      const user = await this.prisma.user.create({
        data: { email: dto.email.toLowerCase(), displayName: dto.displayName, passwordHash, roles: [dto.role] },
      });
      await this.prisma.auditEvent.create({ data: { actorId: user.id, action: 'user.registered', entityType: 'User', entityId: user.id } });
      return this.issue(user.id, user.roles);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('Email already registered');
      throw e;
    }
  }

  async login(dto: LoginDto): Promise<TokenResponse> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email.toLowerCase() } });
    // Same error for unknown email and wrong password, so accounts cannot be enumerated.
    const ok = user && user.passwordHash.startsWith('$argon2') && (await argon2.verify(user.passwordHash, dto.password));
    if (!user || !ok) throw new UnauthorizedException('Invalid email or password');
    return this.issue(user.id, user.roles);
  }

  private async issue(userId: string, roles: TokenResponse['roles']): Promise<TokenResponse> {
    const accessToken = await this.jwt.signAsync({ sub: userId, roles });
    return { accessToken, userId, roles };
  }
}
