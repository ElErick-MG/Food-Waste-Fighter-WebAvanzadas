import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, Matches, MaxLength, MinLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const normalizeEmail = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class RegisterDto {
  @ApiProperty({ example: 'Ana Gómez', minLength: 2, maxLength: 120 })
  @Transform(trim)
  @IsString()
  @MinLength(2, { message: 'El nombre debe tener al menos 2 caracteres.' })
  @MaxLength(120, { message: 'El nombre es demasiado largo.' })
  name!: string;

  @ApiProperty({ example: 'ana@cafeteria.example' })
  @Transform(normalizeEmail)
  @IsEmail({}, { message: 'El correo electrónico no es válido.' })
  @MaxLength(254)
  email!: string;

  @ApiProperty({ example: 'MiClaveSegura123!', minLength: 12, maxLength: 128 })
  @IsString()
  @MinLength(12, { message: 'La contraseña debe tener al menos 12 caracteres.' })
  @MaxLength(128, { message: 'La contraseña admite hasta 128 caracteres.' })
  password!: string;

  @ApiProperty({ example: 'MiClaveSegura123!' })
  @IsString()
  confirmPassword!: string;

  @ApiProperty({ example: 'Cafetería Central', minLength: 2, maxLength: 120 })
  @Transform(trim)
  @IsString()
  @MinLength(2, { message: 'El nombre de la empresa debe tener al menos 2 caracteres.' })
  @MaxLength(120)
  companyName!: string;
}

export class LoginDto {
  @ApiProperty({ example: 'ana@cafeteria.example' })
  @Transform(normalizeEmail)
  @IsEmail({}, { message: 'El correo electrónico no es válido.' })
  @MaxLength(254)
  email!: string;

  @ApiProperty({ example: 'MiClaveSegura123!' })
  @IsString()
  @MinLength(1, { message: 'Ingresa tu contraseña.' })
  @MaxLength(128)
  password!: string;
}

export class ForgotPasswordDto {
  @ApiProperty({ example: 'ana@cafeteria.example' })
  @Transform(normalizeEmail)
  @IsEmail({}, { message: 'El correo electrónico no es válido.' })
  @MaxLength(254)
  email!: string;
}

export class ResetPasswordDto {
  @ApiProperty({ description: 'Token hexadecimal de 64 caracteres de un solo uso' })
  @IsString()
  @Matches(/^[a-f0-9]{64}$/, { message: 'El enlace no es válido o ha caducado.' })
  token!: string;

  @ApiProperty({ minLength: 12, maxLength: 128 })
  @IsString()
  @MinLength(12, { message: 'La contraseña debe tener al menos 12 caracteres.' })
  @MaxLength(128, { message: 'La contraseña admite hasta 128 caracteres.' })
  password!: string;

  @ApiProperty()
  @IsString()
  confirmPassword!: string;
}

export class AddEmployeeDto {
  @ApiProperty({ example: 'Carlos Ruiz', minLength: 2, maxLength: 120 })
  @Transform(trim)
  @IsString()
  @MinLength(2, { message: 'El nombre debe tener al menos 2 caracteres.' })
  @MaxLength(120)
  name!: string;

  @ApiProperty({ example: 'carlos@cafeteria.example' })
  @Transform(normalizeEmail)
  @IsEmail({}, { message: 'El correo electrónico no es válido.' })
  @MaxLength(254)
  email!: string;

  @ApiProperty({ minLength: 12, maxLength: 128 })
  @IsString()
  @MinLength(12, { message: 'La contraseña debe tener al menos 12 caracteres.' })
  @MaxLength(128, { message: 'La contraseña admite hasta 128 caracteres.' })
  password!: string;

  @ApiProperty()
  @IsString()
  confirmPassword!: string;
}
