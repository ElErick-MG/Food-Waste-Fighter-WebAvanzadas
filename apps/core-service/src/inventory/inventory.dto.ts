import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  Validate,
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export const DECIMAL_REGEX = /^(?:0|[1-9]\d{0,8})(?:\.\d{1,3})?$/;
export const ID_REGEX = /^[a-zA-Z0-9_-]{1,30}$/;
export const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const ALLOWED_UNITS = ['kg', 'g', 'l', 'ml', 'unidad'] as const;

export function isValidCivilDate(value: string): boolean {
  if (!DATE_REGEX.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    value >= '1000-01-01' &&
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

export function isValidHttpsImageUrl(value: string): boolean {
  if (value === '') return true;
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      url.hostname.includes('.') &&
      url.href.length <= 500
    );
  } catch {
    return false;
  }
}

@ValidatorConstraint({ name: 'civilDate', async: false })
class CivilDateConstraint implements ValidatorConstraintInterface {
  validate(value: unknown) {
    return typeof value === 'string' && isValidCivilDate(value);
  }
  defaultMessage() {
    return 'Escribe una fecha válida (año 1000–9999).';
  }
}

@ValidatorConstraint({ name: 'httpsImageUrl', async: false })
class HttpsImageUrlConstraint implements ValidatorConstraintInterface {
  validate(value: unknown) {
    if (value === undefined || value === null || value === '') return true;
    return typeof value === 'string' && isValidHttpsImageUrl(value);
  }
  defaultMessage() {
    return 'La imagen debe ser una dirección completa que empiece por https://.';
  }
}

@ValidatorConstraint({ name: 'expiresAfterReceived', async: false })
class ExpiresAfterReceivedConstraint implements ValidatorConstraintInterface {
  validate(value: unknown, args: ValidationArguments) {
    const obj = args.object as UpsertFoodItemDto;
    if (typeof value !== 'string' || typeof obj.receivedDate !== 'string') return true;
    return obj.receivedDate <= value;
  }
  defaultMessage() {
    return 'La caducidad no puede ser anterior al ingreso.';
  }
}

export class UpsertFoodItemDto {
  @ApiProperty({ example: 'Leche entera', minLength: 2, maxLength: 120 })
  @Transform(trim)
  @IsString()
  @MinLength(2, { message: 'El nombre debe tener al menos 2 caracteres.' })
  @MaxLength(120, { message: 'El nombre admite hasta 120 caracteres.' })
  name!: string;

  @ApiProperty({ example: 'demo-category' })
  @IsString()
  @Matches(ID_REGEX, { message: 'Selecciona una categoría válida.' })
  categoryId!: string;

  @ApiProperty({ example: '2.500', description: 'Decimal entre 0 y 999999999.999' })
  @Transform(({ value }) => (typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Matches(DECIMAL_REGEX, {
    message: 'Usa un número entre 0 y 999999999.999, con hasta 3 decimales y punto decimal.',
  })
  quantity!: string;

  @ApiProperty({ enum: ALLOWED_UNITS, example: 'kg' })
  @IsIn(ALLOWED_UNITS, { message: 'Selecciona una unidad válida.' })
  unit!: (typeof ALLOWED_UNITS)[number];

  @ApiProperty({ example: '1.000' })
  @Transform(({ value }) => (typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Matches(DECIMAL_REGEX, {
    message: 'Usa un número entre 0 y 999999999.999, con hasta 3 decimales y punto decimal.',
  })
  minimumStock!: string;

  @ApiProperty({ example: '2026-12-20' })
  @IsString()
  @Validate(CivilDateConstraint)
  receivedDate!: string;

  @ApiProperty({ example: '2026-12-25' })
  @IsString()
  @Validate(CivilDateConstraint)
  @Validate(ExpiresAfterReceivedConstraint)
  expiresDate!: string;

  @ApiPropertyOptional({
    example: 'https://images.example.com/leche.jpg',
    description: 'URL HTTPS opcional (vacía quita la imagen, omitida la conserva)',
  })
  @Transform(({ value }) => {
    if (value === undefined) return undefined;
    if (value === null) return '';
    return typeof value === 'string' ? value.trim() : value;
  })
  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'La URL de la imagen admite hasta 500 caracteres.' })
  @Validate(HttpsImageUrlConstraint)
  imageUrl?: string;
}

export class InventoryQueryDto {
  @ApiPropertyOptional({ default: '' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : ''))
  @IsOptional()
  @IsString()
  @MaxLength(80)
  q?: string = '';

  @ApiPropertyOptional({ default: '' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : ''))
  @IsOptional()
  @IsString()
  @Matches(/^$|^[a-zA-Z0-9_-]{1,30}$/, { message: 'Selecciona una categoría válida.' })
  categoryId?: string = '';

  @ApiPropertyOptional({
    enum: ['', 'soon', 'expired', 'critical', 'warning', 'normal', 'low'],
    default: '',
  })
  @IsOptional()
  @IsIn(['', 'soon', 'expired', 'critical', 'warning', 'normal', 'low'])
  status?: string = '';

  @ApiPropertyOptional({ default: '1' })
  @IsOptional()
  @Matches(/^[1-9]\d{0,4}$/, { message: 'La página no es válida.' })
  page?: string = '1';
}
