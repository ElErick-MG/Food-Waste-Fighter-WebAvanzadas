import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from '../auth/auth.service';
import { AddEmployeeDto } from '../auth/dto/auth.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';

@ApiTags('Users / Team')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly authService: AuthService) {}

  @Get('team')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Lista los integrantes de la empresa (solo ADMIN)' })
  listTeam(@Req() req: any) {
    return this.authService.listTeam(req.user.companyId);
  }

  @Post('team')
  @Roles('ADMIN')
  @Throttle({ default: { limit: 10, ttl: 15 * 60 * 1000 } })
  @ApiOperation({ summary: 'Añade un empleado a la empresa autenticada (solo ADMIN)' })
  addEmployee(@Body() dto: AddEmployeeDto, @Req() req: any) {
    return this.authService.addEmployee(req.user.companyId, dto, req.id);
  }

  @Get('summary')
  @Roles('ADMIN', 'EMPLOYEE')
  @ApiOperation({ summary: 'Resumen de equipo y empresa (usado por composición en API Gateway)' })
  summary(@Req() req: any) {
    return this.authService.teamSummary(req.user.companyId);
  }
}
