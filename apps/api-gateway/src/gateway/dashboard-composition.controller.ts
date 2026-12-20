import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CircuitBreakerService } from '../resilience/circuit-breaker.service';

@ApiTags('Dashboard (Service Composition)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('api/dashboard')
export class DashboardCompositionController {
  constructor(private readonly cb: CircuitBreakerService) {}

  @Get('overview')
  @Roles('ADMIN', 'EMPLOYEE')
  @ApiOperation({
    summary:
      'Caso de composición de servicios: orquesta core-service (inventario/recetas), auth-service (equipo) y chat-service (conectados/mensajes) con Circuit Breaker y fallback controlado',
  })
  @ApiResponse({ status: 200, description: 'Vista compuesta del dashboard' })
  async overview(@Req() req: any) {
    const authHeader = req.headers?.authorization;
    const correlationId = req.id;

    const [coreRes, teamRes, chatRes] = await Promise.all([
      this.cb.call(
        'core-service',
        {
          method: 'GET',
          path: '/dashboard/summary',
          authorization: authHeader,
          correlationId,
        },
        () => ({
          status: 200,
          data: {
            metrics: { total: 0, soon: 0, expired: 0, low: 0 },
            alerts: [],
            suggested: [],
            today: new Date().toISOString().slice(0, 10),
            todayDisplay: '',
            businessTimezone: 'America/Guayaquil',
          },
        }),
      ),
      this.cb.call(
        'auth-service',
        {
          method: 'GET',
          path: '/users/summary',
          authorization: authHeader,
          correlationId,
        },
        () => ({
          status: 200,
          data: {
            company: { id: req.user.companyId, name: req.user.companyName },
            totalMembers: 0,
            adminsCount: 0,
            employeesCount: 0,
            members: [],
          },
        }),
      ),
      this.cb.call(
        'chat-service',
        {
          method: 'GET',
          path: '/chat/overview',
          authorization: authHeader,
          correlationId,
        },
        () => ({
          status: 200,
          data: {
            roomId: null,
            roomName: 'General',
            onlineCount: 0,
            onlineUsers: [],
            recentMessages: [],
          },
        }),
      ),
    ]);

    const degradedServices: string[] = [];
    if (coreRes.fallback) degradedServices.push('core-service');
    if (teamRes.fallback) degradedServices.push('auth-service');
    if (chatRes.fallback) degradedServices.push('chat-service');

    return {
      user: {
        id: req.user.id,
        name: req.user.name,
        email: req.user.email,
        role: req.user.role,
        companyId: req.user.companyId,
        companyName: req.user.companyName,
      },
      inventory: coreRes.data,
      team: teamRes.data,
      chat: chatRes.data,
      degradedServices,
      circuitBreakers: this.cb.getStates(),
    };
  }
}
