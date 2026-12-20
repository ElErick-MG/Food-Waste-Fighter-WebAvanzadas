import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CircuitBreakerService, TargetService } from '../resilience/circuit-breaker.service';

@Controller('api')
export class ProxyController {
  constructor(private readonly cb: CircuitBreakerService) {}

  private async forward(
    res: Response,
    req: any,
    target: TargetService,
    method: string,
    path: string,
    body?: unknown,
    query?: Record<string, any>,
  ) {
    const result = await this.cb.call(target, {
      method,
      path,
      body,
      query,
      authorization: req.headers?.authorization,
      correlationId: req.id,
    });
    return res.status(result.status).json(result.data);
  }

  // ==================== AUTH SERVICE (Public & Protected) ====================
  @ApiTags('Auth (Gateway)')
  @Post('auth/register')
  @ApiOperation({ summary: 'Registro de empresa y administrador -> auth-service' })
  register(@Body() body: any, @Req() req: any, @Res() res: Response) {
    return this.forward(res, req, 'auth-service', 'POST', '/auth/register', body);
  }

  @ApiTags('Auth (Gateway)')
  @Post('auth/login')
  @ApiOperation({ summary: 'Inicio de sesión y emisión de JWT -> auth-service' })
  login(@Body() body: any, @Req() req: any, @Res() res: Response) {
    return this.forward(res, req, 'auth-service', 'POST', '/auth/login', body);
  }

  @ApiTags('Auth (Gateway)')
  @Post('auth/forgot')
  @ApiOperation({ summary: 'Solicitud de recuperación de contraseña -> auth-service' })
  forgot(@Body() body: any, @Req() req: any, @Res() res: Response) {
    return this.forward(res, req, 'auth-service', 'POST', '/auth/forgot', body);
  }

  @ApiTags('Auth (Gateway)')
  @Post('auth/reset')
  @ApiOperation({ summary: 'Restablecimiento de contraseña con token único -> auth-service' })
  reset(@Body() body: any, @Req() req: any, @Res() res: Response) {
    return this.forward(res, req, 'auth-service', 'POST', '/auth/reset', body);
  }

  @ApiTags('Auth (Gateway)')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('auth/logout')
  @ApiOperation({ summary: 'Cierre de sesión y revocación de tokens -> auth-service' })
  logout(@Req() req: any, @Res() res: Response) {
    return this.forward(res, req, 'auth-service', 'POST', '/auth/logout');
  }

  @ApiTags('Auth (Gateway)')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('auth/me')
  @ApiOperation({ summary: 'Perfil del usuario autenticado -> auth-service' })
  me(@Req() req: any, @Res() res: Response) {
    return this.forward(res, req, 'auth-service', 'GET', '/auth/me');
  }

  // ==================== USERS / TEAM (RBAC ADMIN) ====================
  @ApiTags('Team (Gateway)')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Get('users/team')
  @ApiOperation({ summary: 'Lista el equipo de la empresa (solo ADMIN) -> auth-service' })
  listTeam(@Req() req: any, @Res() res: Response) {
    return this.forward(res, req, 'auth-service', 'GET', '/users/team');
  }

  @ApiTags('Team (Gateway)')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Post('users/team')
  @ApiOperation({ summary: 'Añade un empleado a la empresa (solo ADMIN) -> auth-service' })
  addEmployee(@Body() body: any, @Req() req: any, @Res() res: Response) {
    return this.forward(res, req, 'auth-service', 'POST', '/users/team', body);
  }

  // ==================== CATEGORIES (RBAC) ====================
  @ApiTags('Categories (Gateway)')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'EMPLOYEE')
  @Get('categories')
  @ApiOperation({ summary: 'Lista categorías de la empresa -> core-service' })
  listCategories(@Req() req: any, @Res() res: Response) {
    return this.forward(res, req, 'core-service', 'GET', '/categories');
  }

  @ApiTags('Categories (Gateway)')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Post('categories')
  @ApiOperation({ summary: 'Crea una categoría (solo ADMIN) -> core-service' })
  createCategory(@Body() body: any, @Req() req: any, @Res() res: Response) {
    return this.forward(res, req, 'core-service', 'POST', '/categories', body);
  }

  @ApiTags('Categories (Gateway)')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Patch('categories/:id')
  @ApiOperation({ summary: 'Edita una categoría (solo ADMIN) -> core-service' })
  updateCategory(@Param('id') id: string, @Body() body: any, @Req() req: any, @Res() res: Response) {
    return this.forward(res, req, 'core-service', 'PATCH', `/categories/${encodeURIComponent(id)}`, body);
  }

  @ApiTags('Categories (Gateway)')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Delete('categories/:id')
  @ApiOperation({ summary: 'Elimina una categoría (solo ADMIN) -> core-service' })
  deleteCategory(@Param('id') id: string, @Body() body: any, @Req() req: any, @Res() res: Response) {
    return this.forward(res, req, 'core-service', 'DELETE', `/categories/${encodeURIComponent(id)}`, body);
  }

  // ==================== INVENTORY & EXPIRATION ====================
  @ApiTags('Inventory (Gateway)')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'EMPLOYEE')
  @Get('inventory')
  @ApiOperation({ summary: 'Lista paginada de alimentos con búsqueda y filtros -> core-service' })
  listInventory(@Query() query: Record<string, any>, @Req() req: any, @Res() res: Response) {
    return this.forward(res, req, 'core-service', 'GET', '/inventory', undefined, query);
  }

  @ApiTags('Inventory (Gateway)')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'EMPLOYEE')
  @Get('expiration')
  @ApiOperation({ summary: 'Alias de consulta de caducidades -> core-service /inventory' })
  listExpiration(@Query() query: Record<string, any>, @Req() req: any, @Res() res: Response) {
    return this.forward(res, req, 'core-service', 'GET', '/inventory', undefined, query);
  }

  @ApiTags('Inventory (Gateway)')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'EMPLOYEE')
  @Get('inventory/shelf')
  @ApiOperation({ summary: 'Snapshot para la vista de refrigerador 3D -> core-service' })
  shelf(@Query() query: Record<string, any>, @Req() req: any, @Res() res: Response) {
    return this.forward(res, req, 'core-service', 'GET', '/inventory/shelf', undefined, query);
  }

  @ApiTags('Inventory (Gateway)')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'EMPLOYEE')
  @Get('inventory/:id')
  @ApiOperation({ summary: 'Detalle de producto -> core-service' })
  getInventoryItem(@Param('id') id: string, @Req() req: any, @Res() res: Response) {
    return this.forward(res, req, 'core-service', 'GET', `/inventory/${encodeURIComponent(id)}`);
  }

  @ApiTags('Inventory (Gateway)')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'EMPLOYEE')
  @Post('inventory')
  @ApiOperation({ summary: 'Registra un producto -> core-service' })
  createInventoryItem(@Body() body: any, @Req() req: any, @Res() res: Response) {
    return this.forward(res, req, 'core-service', 'POST', '/inventory', body);
  }

  @ApiTags('Inventory (Gateway)')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'EMPLOYEE')
  @Patch('inventory/:id')
  @ApiOperation({ summary: 'Actualiza un producto -> core-service' })
  updateInventoryItem(@Param('id') id: string, @Body() body: any, @Req() req: any, @Res() res: Response) {
    return this.forward(res, req, 'core-service', 'PATCH', `/inventory/${encodeURIComponent(id)}`, body);
  }

  @ApiTags('Inventory (Gateway)')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Delete('inventory/:id')
  @ApiOperation({ summary: 'Elimina un producto (solo ADMIN) -> core-service' })
  deleteInventoryItem(@Param('id') id: string, @Body() body: any, @Req() req: any, @Res() res: Response) {
    return this.forward(res, req, 'core-service', 'DELETE', `/inventory/${encodeURIComponent(id)}`, body);
  }

  // ==================== RECIPES ====================
  @ApiTags('Recipes (Gateway)')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'EMPLOYEE')
  @Get('recipes')
  @ApiOperation({ summary: 'Lista paginada de recetas -> core-service' })
  listRecipes(@Query() query: Record<string, any>, @Req() req: any, @Res() res: Response) {
    return this.forward(res, req, 'core-service', 'GET', '/recipes', undefined, query);
  }

  @ApiTags('Recipes (Gateway)')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Post('recipes')
  @ApiOperation({ summary: 'Crea una receta (solo ADMIN) -> core-service' })
  createRecipe(@Body() body: any, @Req() req: any, @Res() res: Response) {
    return this.forward(res, req, 'core-service', 'POST', '/recipes', body);
  }

  @ApiTags('Recipes (Gateway)')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'EMPLOYEE')
  @Get('recipes/:id')
  @ApiOperation({ summary: 'Detalle de receta con disponibilidad -> core-service' })
  getRecipe(@Param('id') id: string, @Req() req: any, @Res() res: Response) {
    return this.forward(res, req, 'core-service', 'GET', `/recipes/${encodeURIComponent(id)}`);
  }

  // ==================== CHAT REST ====================
  @ApiTags('Chat (Gateway)')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'EMPLOYEE')
  @Get('chat/rooms/general')
  @ApiOperation({ summary: 'Sala General e historial inicial -> chat-service' })
  chatGeneral(@Req() req: any, @Res() res: Response) {
    return this.forward(res, req, 'chat-service', 'GET', '/chat/rooms/general');
  }

  @ApiTags('Chat (Gateway)')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'EMPLOYEE')
  @Get('chat/rooms/:roomId/messages')
  @ApiOperation({ summary: 'Historial paginado por cursor -> chat-service' })
  chatMessages(
    @Param('roomId') roomId: string,
    @Query() query: Record<string, any>,
    @Req() req: any,
    @Res() res: Response,
  ) {
    return this.forward(
      res,
      req,
      'chat-service',
      'GET',
      `/chat/rooms/${encodeURIComponent(roomId)}/messages`,
      undefined,
      query,
    );
  }
}
