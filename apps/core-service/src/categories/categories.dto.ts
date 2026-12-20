import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class UpsertCategoryDto {
  @ApiProperty({ example: 'Vegetales', minLength: 2, maxLength: 80 })
  @Transform(trim)
  @IsString()
  @MinLength(2, { message: 'Escribe un nombre de al menos 2 caracteres.' })
  @MaxLength(80, { message: 'El nombre admite hasta 80 caracteres.' })
  name!: string;

  @ApiPropertyOptional({ example: '#2F9E5B', description: 'Hex color #RRGGBB' })
  @Transform(({ value }) => {
    if (typeof value !== 'string') return undefined;
    const trimmed = value.trim();
    return trimmed === '' ? undefined : trimmed.toUpperCase();
  })
  @IsOptional()
  @Matches(/^#[0-9A-F]{6}$/, { message: 'Elige un color válido en formato #RRGGBB.' })
  color?: string;
}

export class ConfirmDeleteDto {
  @ApiProperty({ example: 'yes', description: 'Debe ser "yes" para confirmar eliminación' })
  @IsString()
  @Matches(/^yes$/, { message: 'Confirma la eliminación para continuar.' })
  confirm!: string;
}
