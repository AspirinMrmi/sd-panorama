-- AlterTable
ALTER TABLE "TodoItem" ADD COLUMN "projectId" TEXT,
ADD COLUMN "timelineRow" INTEGER;

-- CreateTable
CREATE TABLE "ProjectTimeline" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "anchorWeekIdx" INTEGER NOT NULL DEFAULT 0,
    "anchorDayIdx" INTEGER NOT NULL DEFAULT 0,
    "anchorDate" TEXT NOT NULL,
    "fillMode" TEXT NOT NULL DEFAULT 'forward',
    "weeksCount" INTEGER NOT NULL DEFAULT 6,
    "rowsPerWeek" INTEGER NOT NULL DEFAULT 2,
    "day0Date" TEXT,
    "minNegativeDay" INTEGER,
    "dateFormat" TEXT NOT NULL DEFAULT 'dash',
    "rowMeta" JSONB,
    "customHolidays" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectTimeline_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProjectTimeline_projectId_key" ON "ProjectTimeline"("projectId");

-- CreateIndex
CREATE INDEX "TodoItem_projectId_dueDate_idx" ON "TodoItem"("projectId", "dueDate");

-- AddForeignKey
ALTER TABLE "ProjectTimeline" ADD CONSTRAINT "ProjectTimeline_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TodoItem" ADD CONSTRAINT "TodoItem_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;
