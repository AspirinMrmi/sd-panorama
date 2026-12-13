-- DropIndex
DROP INDEX "BookmarkCategory_teamId_idx";

-- DropIndex
DROP INDEX "BookmarkCategory_teamId_name_key";

-- AlterTable
ALTER TABLE "BookmarkCategory" ADD COLUMN "parentId" TEXT;

-- CreateIndex
CREATE INDEX "BookmarkCategory_teamId_parentId_idx" ON "BookmarkCategory"("teamId", "parentId");

-- AddForeignKey
ALTER TABLE "BookmarkCategory" ADD CONSTRAINT "BookmarkCategory_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "BookmarkCategory"("id") ON DELETE CASCADE ON UPDATE CASCADE;
