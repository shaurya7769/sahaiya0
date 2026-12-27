import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/auth-user';
import { CreateListingDto, DiscoveryQuery, UpdateListingDto, UpsertProviderProfileDto } from './catalog.dto';

export interface DiscoveryResult {
  listingId: string;
  title: string;
  basePriceMinor: number;
  currency: string;
  providerId: string;
  providerName: string;
  distanceM: number;
  ratingAvg: number | null;
  ratingCount: number;
  completedJobs: number;
}

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  categories() {
    return this.prisma.serviceCategory.findMany({ orderBy: { name: 'asc' } });
  }

  async upsertProfile(user: AuthUser, dto: UpsertProviderProfileDto) {
    const profile = await this.prisma.providerProfile.upsert({
      where: { userId: user.id },
      update: dto,
      create: { ...dto, userId: user.id },
    });
    await this.prisma.auditEvent.create({ data: { actorId: user.id, action: 'provider.profile_saved', entityType: 'ProviderProfile', entityId: profile.id } });
    return profile;
  }

  async publicProfile(providerId: string) {
    const p = await this.prisma.providerProfile.findUnique({
      where: { id: providerId },
      select: {
        id: true,
        bio: true,
        verifiedAt: true,
        user: { select: { displayName: true } },
        listings: { where: { published: true }, include: { category: true } },
        reviews: { orderBy: { createdAt: 'desc' }, take: 20, select: { rating: true, comment: true, createdAt: true } },
      },
    });
    if (!p) throw new NotFoundException('Provider not found');
    const [rating, completedJobs] = await Promise.all([
      this.prisma.review.aggregate({ where: { providerId }, _avg: { rating: true }, _count: true }),
      this.prisma.job.count({ where: { providerId, status: 'COMPLETED' } }),
    ]);
    // Declared area centre is deliberately not returned: it may be the provider's home.
    return { ...p, ratingAvg: rating._avg.rating, ratingCount: rating._count, completedJobs };
  }

  private async myProfileOrThrow(user: AuthUser) {
    const profile = await this.prisma.providerProfile.findUnique({ where: { userId: user.id } });
    if (!profile) throw new ForbiddenException('Create your provider profile first');
    return profile;
  }

  async createListing(user: AuthUser, dto: CreateListingDto) {
    const profile = await this.myProfileOrThrow(user);
    const category = await this.prisma.serviceCategory.findUnique({ where: { slug: dto.categorySlug } });
    if (!category) throw new NotFoundException('Unknown category');
    return this.prisma.serviceListing.create({
      data: {
        providerId: profile.id,
        categoryId: category.id,
        title: dto.title,
        description: dto.description,
        basePriceMinor: dto.basePriceMinor,
      },
    });
  }

  async updateListing(user: AuthUser, id: string, dto: UpdateListingDto) {
    const profile = await this.myProfileOrThrow(user);
    const listing = await this.prisma.serviceListing.findUnique({ where: { id } });
    if (!listing) throw new NotFoundException('Listing not found');
    if (listing.providerId !== profile.id) throw new ForbiddenException('Not your listing');
    return this.prisma.serviceListing.update({ where: { id }, data: dto });
  }

  async getListing(id: string) {
    const listing = await this.prisma.serviceListing.findFirst({
      where: { id, published: true },
      include: { category: true, provider: { select: { id: true, user: { select: { displayName: true } } } } },
    });
    if (!listing) throw new NotFoundException('Listing not found');
    return listing;
  }

  myListings(user: AuthUser) {
    return this.prisma.serviceListing.findMany({ where: { provider: { userId: user.id } }, include: { category: true }, orderBy: { createdAt: 'desc' } });
  }

  /**
   * Published listings in a category whose provider's declared area covers the customer's point.
   * Eligibility is filtered first (category, published, in area); only then are results ordered,
   * by distance. Ratings are shown alongside, but never used to hide an eligible provider.
   */
  async discover(q: DiscoveryQuery): Promise<DiscoveryResult[]> {
    const rows = await this.prisma.$queryRaw<DiscoveryResult[]>`
      WITH here AS (SELECT ST_SetSRID(ST_MakePoint(${q.lng}, ${q.lat}), 4326)::geography AS g)
      SELECT l.id AS "listingId", l.title, l."basePriceMinor", l.currency,
             p.id AS "providerId", u."displayName" AS "providerName",
             ST_Distance(ST_SetSRID(ST_MakePoint(p."areaLng", p."areaLat"), 4326)::geography, here.g)::float AS "distanceM",
             (SELECT AVG(r.rating)::float FROM "Review" r WHERE r."providerId" = p.id) AS "ratingAvg",
             (SELECT COUNT(*)::int FROM "Review" r WHERE r."providerId" = p.id) AS "ratingCount",
             (SELECT COUNT(*)::int FROM "Job" j WHERE j."providerId" = p.id AND j.status = 'COMPLETED') AS "completedJobs"
      FROM "ServiceListing" l
      JOIN "ServiceCategory" c ON c.id = l."categoryId"
      JOIN "ProviderProfile" p ON p.id = l."providerId"
      JOIN "User" u ON u.id = p."userId"
      CROSS JOIN here
      WHERE c.slug = ${q.category}
        AND l.published = true
        AND ST_DWithin(ST_SetSRID(ST_MakePoint(p."areaLng", p."areaLat"), 4326)::geography, here.g, p."areaRadiusM")
      ORDER BY "distanceM" ASC
      LIMIT ${q.limit ?? 20}`;
    // Round distance so a provider's exact base point cannot be triangulated.
    return rows.map((r) => ({ ...r, distanceM: Math.max(500, Math.round(r.distanceM / 500) * 500) }));
  }
}
