import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import type { JwtUserPayload } from './roles.decorator';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const header = req.headers?.authorization;
    if (!header || typeof header !== 'string' || !header.startsWith('Bearer ')) {
      throw new UnauthorizedException('Token de autenticación requerido.');
    }
    const token = header.slice(7).trim();
    let payload: JwtUserPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtUserPayload>(token, {
        secret: process.env.JWT_SECRET || 'dev-insecure-jwt-secret-change-me',
        issuer: process.env.JWT_ISSUER || 'fwf-auth-service',
        audience: process.env.JWT_AUDIENCE || 'fwf-platform',
      });
    } catch {
      throw new UnauthorizedException('El token es inválido o ha caducado.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        companyId: true,
        tokenVersion: true,
        company: { select: { name: true } },
      },
    });

    if (!user || user.tokenVersion !== payload.tokenVersion) {
      throw new UnauthorizedException('La sesión fue revocada. Inicia sesión nuevamente.');
    }

    req.user = {
      sub: user.id,
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      companyId: user.companyId,
      companyName: user.company.name,
      tokenVersion: user.tokenVersion,
    };
    return true;
  }
}
