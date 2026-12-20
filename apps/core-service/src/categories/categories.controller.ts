import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CategoriesService } from './categories.service';
import { ConfirmDeleteDto, UpsertCategoryDto } from './categories.dto';

@ApiTags('Categories')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Get()
  @Roles('ADMIN', 'EMPLOYEE')
  @ApiOperation({ summary: 'Lista categorías de la empresa con conteo de productos y paleta' })
  list(@Req() req: any) {
    return this.categoriesService.list(req.user.companyId);
  }

  @Post()
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Crea una categoría con color opcional o de paleta (solo ADMIN)' })
  create(@Body() dto: UpsertCategoryDto, @Req() req: any) {
    return this.categoriesService.create(req.user.companyId, dto, req.id);
  }

  @Patch(':id')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Actualiza nombre y/o color de una categoría (solo ADMIN)' })
  update(@Param('id') id: string, @Body() dto: UpsertCategoryDto, @Req() req: any) {
    return this.categoriesService.update(req.user.companyId, id, dto, req.id);
  }

  @Delete(':id')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Elimina una categoría sin productos tras confirmación explícita (solo ADMIN)' })
  remove(@Param('id') id: string, @Body() _confirm: ConfirmDeleteDto, @Req() req: any) {
    return this.categoriesService.remove(req.user.companyId, id, req.id);
  }
}
