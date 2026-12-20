import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  Validate,
  ValidateNested,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { DECIMAL_REGEX } from '../inventory/inventory.dto';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

@ValidatorConstraint({ name: 'positiveDecimal', async: false })
class PositiveDecimalConstraint implements ValidatorConstraintInterface {
  validate(value: unknown) {
    return typeof value === 'string' && DECIMAL_REGEX.test(value) && Number(value) > 0;
  }
  defaultMessage() {
    return 'La cantidad del ingrediente debe ser positiva con hasta 3 decimales.';
  }
}

export class RecipeIngredientDto {
  @ApiProperty({ example: 'Zanahoria' })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ example: '0.500' })
  @Transform(({ value }) => (typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Validate(PositiveDecimalConstraint)
  quantity!: string;

  @ApiProperty({ example: 'kg' })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(20)
  unit!: string;
}

export class CreateRecipeDto {
  @ApiProperty({ example: 'Crema de zanahoria', minLength: 2, maxLength: 120 })
  @Transform(trim)
  @IsString()
  @MinLength(2, { message: 'Escribe un nombre de al menos 2 caracteres.' })
  @MaxLength(120, { message: 'El nombre admite hasta 120 caracteres.' })
  name!: string;

  @ApiProperty({ example: 'Aprovecha zanahorias próximas a caducar.' })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Escribe una descripción.' })
  @MaxLength(500, { message: 'La descripción admite hasta 500 caracteres.' })
  description!: string;

  @ApiProperty({ example: '1. Pelar y picar.\n2. Hervir 15 minutos.\n3. Licuar.' })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Escribe al menos un paso.' })
  @MaxLength(3000, { message: 'La preparación admite hasta 3000 caracteres.' })
  preparation!: string;

  @ApiProperty({ type: [RecipeIngredientDto] })
  @IsArray({ message: 'Envía entre 1 y 20 ingredientes.' })
  @ArrayMinSize(1, { message: 'Escribe entre 1 y 20 ingredientes.' })
  @ArrayMaxSize(20, { message: 'Escribe entre 1 y 20 ingredientes.' })
  @ValidateNested({ each: true })
  @Type(() => RecipeIngredientDto)
  ingredients!: RecipeIngredientDto[];
}

export class RecipesQueryDto {
  @Matches(/^[1-9]\d{0,4}$/, { message: 'La página no es válida.' })
  page?: string = '1';
}
