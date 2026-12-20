import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CreateRecipeDto } from './recipes.dto';
import { RecipesService } from './recipes.service';

@ApiTags('Recipes')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('recipes')
export class RecipesController {
  constructor(private readonly recipesService: RecipesService) {}

  @Get()
  @Roles('ADMIN', 'EMPLOYEE')
  @ApiOperation({ summary: 'Lista paginada de recetas de la empresa' })
  list(@Query('page') page: string | undefined, @Req() req: any) {
    const parsedPage = page && /^[1-9]\d{0,4}$/.test(page) ? Number(page) : 1;
    return this.recipesService.list(req.user.companyId, parsedPage);
  }

  @Post()
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Crea una receta con ingredientes (solo ADMIN) y publica recipe.created' })
  create(@Body() dto: CreateRecipeDto, @Req() req: any) {
    return this.recipesService.create(req.user.companyId, dto, req.id);
  }

  @Get(':id')
  @Roles('ADMIN', 'EMPLOYEE')
  @ApiOperation({ summary: 'Detalle de receta con disponibilidad de ingredientes en inventario vigente' })
  detail(@Param('id') id: string, @Req() req: any) {
    return this.recipesService.detail(req.user.companyId, id);
  }
}
