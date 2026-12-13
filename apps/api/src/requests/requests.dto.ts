import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDate, IsInt, IsLatitude, IsLongitude, IsOptional, IsString, IsUUID, Length, Max, Min } from 'class-validator';

export class CreateRequestDto {
  @ApiProperty({ example: 'house-cleaning' }) @IsString() categorySlug!: string;
  @ApiPropertyOptional({ description: 'Ask one specific listing; otherwise any eligible provider nearby may quote' })
  @IsOptional() @IsUUID() listingId?: string;
  @ApiProperty() @IsString() @Length(10, 2000) description!: string;
  @ApiProperty() @IsLatitude() approxLat!: number;
  @ApiProperty() @IsLongitude() approxLng!: number;
  @ApiProperty({ description: 'Shown to the provider only once a job is scheduled' })
  @IsString() @Length(5, 300) exactAddress!: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Date) @IsDate() preferredAt?: Date;
}

export class ProposeQuoteDto {
  @ApiProperty() @IsString() @Length(5, 2000) scope!: string;
  @ApiProperty({ description: 'Amount in paise' }) @IsInt() @Min(0) @Max(100_000_000) amountMinor!: number;
  @ApiProperty() @Type(() => Date) @IsDate() scheduledFor!: Date;
  @ApiProperty() @Type(() => Date) @IsDate() validUntil!: Date;
}
