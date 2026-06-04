-- AlterTable
ALTER TABLE "administrators" ADD COLUMN IF NOT EXISTS "preferences" JSONB;
