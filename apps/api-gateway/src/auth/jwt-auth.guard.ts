import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { GatewayUser } from './roles.decorator';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const header = req.headers?.authorization;
    if (!header || typeof header !== 'string' || !header.startsWith('Bearer ')) {
      throw new UnauthorizedException('Token de autenticación requerido.');
    }
    const token = header.slice(7).trim();
    try {
      const payload = await this.jwtService.verifyAsync<Omit<GatewayUser, 'id'>>(token, {
        secret: process.env.JWT_SECRET || 'dev-insecure-jwt-secret-change-me',
        issuer: process.env.JWT_ISSUER || 'fwf-auth-service',
        audience: process.env.JWT_AUDIENCE || 'fwf-platform',
      });
      if (!payload?.sub || !payload?.companyId || !payload?.role) {
        throw new UnauthorizedException('Token incompleto.');
      }
      req.user = { ...payload, id: payload.sub };
      return true;
    } catch {
      throw new UnauthorizedException('El token es inválido o ha caducado.');
    }
  }
}
