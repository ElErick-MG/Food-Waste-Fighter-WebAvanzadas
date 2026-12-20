import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';

export interface ChatAuthUser {
  id: string;
  sub: string;
  companyId: string;
  companyName: string;
  name: string;
  email: string;
  role: 'ADMIN' | 'EMPLOYEE';
  tokenVersion: number;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async verifyToken(token: string): Promise<ChatAuthUser> {
    let payload: Omit<ChatAuthUser, 'id'>;
    try {
      payload = await this.jwtService.verifyAsync<Omit<ChatAuthUser, 'id'>>(token, {
        secret: process.env.JWT_SECRET || 'dev-insecure-jwt-secret-change-me',
        issuer: process.env.JWT_ISSUER || 'fwf-auth-service',
        audience: process.env.JWT_AUDIENCE || 'fwf-platform',
      });
    } catch {
      throw new UnauthorizedException('El token es inválido o ha caducado.');
    }

    if (!payload?.sub || !payload?.companyId || !payload?.role) {
      throw new UnauthorizedException('Token incompleto.');
    }

    // Verify revocation against local UserDirectory projection (updated via RabbitMQ)
    const dir = await this.prisma.userDirectory.findUnique({ where: { userId: payload.sub } });
    if (dir && dir.tokenVersion > (payload.tokenVersion ?? 0)) {
      throw new UnauthorizedException('La sesión fue revocada. Inicia sesión de nuevo.');
    }

    return {
      ...payload,
      id: payload.sub,
      name: dir?.name || payload.name,
    };
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const header = req.headers?.authorization;
    if (!header || typeof header !== 'string' || !header.startsWith('Bearer ')) {
      throw new UnauthorizedException('Token de autenticación requerido.');
    }
    req.user = await this.verifyToken(header.slice(7).trim());
    return true;
  }
}
