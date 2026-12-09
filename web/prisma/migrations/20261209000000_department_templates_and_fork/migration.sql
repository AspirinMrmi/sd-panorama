-- CreateEnum
CREATE TYPE "TemplateVisibility" AS ENUM ('TEAM', 'DEPARTMENT', 'PRIVATE');

-- DropIndex
DROP INDEX "NodeTemplate_teamId_name_key";

-- AlterTable
ALTER TABLE "NodeTemplate"
ADD COLUMN "ownerId" TEXT,
ADD COLUMN "departmentId" TEXT,
ADD COLUMN "visibility" "TemplateVisibility" NOT NULL DEFAULT 'TEAM',
ADD COLUMN "forkedFromId" TEXT;

-- CreateIndex
CREATE INDEX "NodeTemplate_teamId_visibility_departmentId_idx" ON "NodeTemplate"("teamId", "visibility", "departmentId");

-- CreateIndex
CREATE INDEX "NodeTemplate_ownerId_visibility_idx" ON "NodeTemplate"("ownerId", "visibility");

-- Scoped partial unique indexes
CREATE UNIQUE INDEX "NodeTemplate_team_name_key"
  ON "NodeTemplate"("teamId", "name")
  WHERE "visibility" = 'TEAM';

CREATE UNIQUE INDEX "NodeTemplate_department_name_key"
  ON "NodeTemplate"("teamId", "departmentId", "name")
  WHERE "visibility" = 'DEPARTMENT' AND "departmentId" IS NOT NULL;

CREATE UNIQUE INDEX "NodeTemplate_private_owner_name_key"
  ON "NodeTemplate"("ownerId", "name")
  WHERE "visibility" = 'PRIVATE' AND "ownerId" IS NOT NULL;

-- AddForeignKey
ALTER TABLE "NodeTemplate" ADD CONSTRAINT "NodeTemplate_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NodeTemplate" ADD CONSTRAINT "NodeTemplate_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NodeTemplate" ADD CONSTRAINT "NodeTemplate_forkedFromId_fkey" FOREIGN KEY ("forkedFromId") REFERENCES "NodeTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;
