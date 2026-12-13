import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsIn, IsString, Length, Matches } from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: 'asha@example.org' })
  @IsEmail()
  email!: string;

  @ApiProperty({ minLength: 10, description: 'At least 10 characters with a letter and a digit' })
  @IsString()
  @Length(10, 128)
  @Matches(/(?=.*[A-Za-z])(?=.*\d)/, { message: 'password must contain a letter and a digit' })
  password!: string;

  @ApiProperty({ example: 'Asha' })
  @IsString()
  @Length(1, 80)
  displayName!: string;

  @ApiProperty({ enum: ['CUSTOMER', 'PROVIDER'], description: 'Admins are never self-registered' })
  @IsIn(['CUSTOMER', 'PROVIDER'])
  role!: 'CUSTOMER' | 'PROVIDER';
}

export class LoginDto {
  @ApiProperty()
  @IsEmail()
  email!: string;

  @ApiProperty()
  @IsString()
  password!: string;
}

export class TokenResponse {
  @ApiProperty()
  accessToken!: string;

  @ApiProperty()
  userId!: string;

  @ApiProperty({ enum: ['CUSTOMER', 'PROVIDER', 'ADMIN'], isArray: true })
  roles!: string[];
}
