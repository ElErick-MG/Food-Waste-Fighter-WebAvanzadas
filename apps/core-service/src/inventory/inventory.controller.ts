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
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ConfirmDeleteDto } from '../categories/categories.dto';
import { InventoryQueryDto, UpsertFoodItemDto } from './inventory.dto';
import { InventoryService } from './inventory.service';

@ApiTags('Inventory & Expiration')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get()
  @Roles('ADMIN', 'EMPLOYEE')
  @ApiOperation({ summary: 'Lista paginada de alimentos (10/pág) con búsqueda y filtros de caducidad' })
  list(@Query() query: InventoryQueryDto, @Req() req: any) {
    return this.inventoryService.list(req.user.companyId, query);
  }

  @Get('shelf')
  @Roles('ADMIN', 'EMPLOYEE')
  @ApiOperation({ summary: 'Snapshot de solo lectura para la vista interactiva de la refri 3D' })
  shelf(@Query() query: InventoryQueryDto, @Req() req: any) {
    return this.inventoryService.shelf(req.user.companyId, req.user.role, {
      status: query.status,
      categoryId: query.categoryId,
    });
  }

  @Get(':id')
  @Roles('ADMIN', 'EMPLOYEE')
  @ApiOperation({ summary: 'Detalle de un alimento validado por empresa' })
  findOne(@Param('id') id: string, @Req() req: any) {
    return this.inventoryService.findOne(req.user.companyId, id);
  }

  @Post()
  @Roles('ADMIN', 'EMPLOYEE')
  @ApiOperation({ summary: 'Registra un alimento y publica eventos RabbitMQ' })
  create(@Body() dto: UpsertFoodItemDto, @Req() req: any) {
    return this.inventoryService.create(req.user.companyId, dto, req.id);
  }

  @Patch(':id')
  @Roles('ADMIN', 'EMPLOYEE')
  @ApiOperation({ summary: 'Actualiza un alimento y publica eventos RabbitMQ' })
  update(@Param('id') id: string, @Body() dto: UpsertFoodItemDto, @Req() req: any) {
    return this.inventoryService.update(req.user.companyId, id, dto, req.id);
  }

  @Delete(':id')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Elimina un alimento con confirmación explícita (solo ADMIN)' })
  remove(@Param('id') id: string, @Body() _confirm: ConfirmDeleteDto, @Req() req: any) {
    return this.inventoryService.remove(req.user.companyId, id, req.id);
  }
}
