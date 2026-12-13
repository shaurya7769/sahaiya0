-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "postgis";

-- Spatial index for "providers whose declared area covers this point" (see DiscoveryService).
-- Prisma cannot express expression indexes, so it lives only in this migration.
CREATE INDEX IF NOT EXISTS "ProviderProfile_area_geog_idx"
  ON "ProviderProfile"
  USING GIST ((ST_SetSRID(ST_MakePoint("areaLng", "areaLat"), 4326)::geography));
