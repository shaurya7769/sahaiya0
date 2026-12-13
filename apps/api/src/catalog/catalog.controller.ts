import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, Public, RequireRoles } from '../common/auth-user';
import { CreateListingDto, DiscoveryQuery, UpdateListingDto, UpsertProviderProfileDto } from './catalog.dto';
import { CatalogService } from './catalog.service';

@ApiTags('catalog')
@ApiBearerAuth()
@Controller()
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Public()
  @Get('categories')
  categories() {
    return this.catalog.categories();
  }

  @Public()
  @Get('discovery')
  discover(@Query() q: DiscoveryQuery) {
    return this.catalog.discover(q);
  }

  @Public()
  @Get('providers/:id')
  provider(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalog.publicProfile(id);
  }

  @RequireRoles('PROVIDER')
  @Put('providers/me')
  upsertProfile(@CurrentUser() user: AuthUser, @Body() dto: UpsertProviderProfileDto) {
    return this.catalog.upsertProfile(user, dto);
  }

  @Public()
  @Get('listings/:id')
  listing(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalog.getListing(id);
  }

  @RequireRoles('PROVIDER')
  @Get('me/listings')
  myListings(@CurrentUser() user: AuthUser) {
    return this.catalog.myListings(user);
  }

  @RequireRoles('PROVIDER')
  @Post('listings')
  createListing(@CurrentUser() user: AuthUser, @Body() dto: CreateListingDto) {
    return this.catalog.createListing(user, dto);
  }

  @RequireRoles('PROVIDER')
  @Patch('listings/:id')
  updateListing(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateListingDto) {
    return this.catalog.updateListing(user, id, dto);
  }
}
