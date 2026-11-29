-- Funcionalidades 3 a 8: Preventivos recurrentes, Offboarding, Licencias Agente v3 e IPAM Multi-CIDR/Multi-Sede
ALTER TABLE "employees"
  ADD COLUMN IF NOT EXISTS "active" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "offboarded_at" TIMESTAMP(3);

ALTER TABLE "maintenances"
  ADD COLUMN IF NOT EXISTS "recurrence_days" INTEGER,
  ADD COLUMN IF NOT EXISTS "checklist" JSONB DEFAULT '[]';

ALTER TABLE "licenses"
  ADD COLUMN IF NOT EXISTS "match_pattern" TEXT;

ALTER TABLE "subnets"
  ADD COLUMN IF NOT EXISTS "site" TEXT NOT NULL DEFAULT 'Principal';

DROP INDEX IF EXISTS "subnets_cidr_key";
CREATE UNIQUE INDEX IF NOT EXISTS "subnets_cidr_site_key" ON "subnets"("cidr", "site");

ALTER TABLE "discovered_hosts"
  ADD COLUMN IF NOT EXISTS "vendor" TEXT,
  ADD COLUMN IF NOT EXISTS "device_type" TEXT,
  ADD COLUMN IF NOT EXISTS "open_ports" INTEGER[] DEFAULT ARRAY[]::INTEGER[];
