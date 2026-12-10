-- Indexes Prisma's schema language cannot describe. Safe to run more than once.
-- The worker query is "unprocessed rows, oldest first", so a partial index stays small
-- as history grows. Name and mobile search use LIKE/ILIKE; a trigram index serves that.
-- If this database user cannot create extensions, search still works without the index.

CREATE INDEX IF NOT EXISTS "OutboxEvent_pending_idx"
  ON "OutboxEvent" ("availableAt", "id")
  WHERE "processedAt" IS NULL;

DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_trgm;
  EXECUTE 'CREATE INDEX IF NOT EXISTS "User_name_trgm_idx" ON "User" USING gin ("name" gin_trgm_ops)';
  EXECUTE 'CREATE INDEX IF NOT EXISTS "User_number_trgm_idx" ON "User" USING gin ("number" gin_trgm_ops)';
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Skipping pg_trgm indexes: %', SQLERRM;
END $$;
