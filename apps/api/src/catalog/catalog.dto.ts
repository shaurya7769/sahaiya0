import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsLatitude, IsLongitude, IsOptional, IsString, Length, Max, Min } from 'class-validator';

export class UpsertProviderProfileDto {
  @ApiProperty() @IsString() @Length(10, 1000) bio!: string;
  @ApiProperty({ description: 'Centre of the declared service area' }) @IsLatitude() areaLat!: number;
  @ApiProperty() @IsLongitude() areaLng!: number;
  @ApiProperty({ minimum: 500, maximum: 50000 }) @IsInt() @Min(500) @Max(50000) areaRadiusM!: number;
}

export class CreateListingDto {
  @ApiProperty({ example: 'house-cleaning' }) @IsString() categorySlug!: string;
  @ApiProperty() @IsString() @Length(3, 120) title!: string;
  @ApiProperty() @IsString() @Length(10, 2000) description!: string;
  @ApiProperty({ description: 'Price in paise' }) @IsInt() @Min(0) @Max(100_000_000) basePriceMinor!: number;
}

export class UpdateListingDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(3, 120) title?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(10, 2000) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(100_000_000) basePriceMinor?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() published?: boolean;
}

export class DiscoveryQuery {
  @ApiProperty({ example: 'house-cleaning' }) @IsString() category!: string;
  @ApiProperty() @Type(() => Number) @IsLatitude() lat!: number;
  @ApiProperty() @Type(() => Number) @IsLongitude() lng!: number;
  @ApiPropertyOptional({ default: 20 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) limit?: number;
}
