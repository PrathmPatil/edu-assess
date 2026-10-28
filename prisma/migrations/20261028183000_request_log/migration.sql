-- AlterTable
ALTER TABLE "Session" ADD COLUMN "ipAddress" TEXT NOT NULL DEFAULT '',
ADD COLUMN "userAgent" TEXT NOT NULL DEFAULT '',
ADD COLUMN "browser" TEXT NOT NULL DEFAULT '',
ADD COLUMN "os" TEXT NOT NULL DEFAULT '',
ADD COLUMN "device" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "RequestLog" (
    "id" UUID NOT NULL,
    "userId" UUID,
    "organizationId" UUID,
    "sessionId" UUID,
    "email" TEXT NOT NULL DEFAULT '',
    "action" TEXT NOT NULL,
    "statusCode" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "message" TEXT NOT NULL DEFAULT '',
    "ipAddress" TEXT NOT NULL DEFAULT '',
    "userAgent" TEXT NOT NULL DEFAULT '',
    "browser" TEXT NOT NULL DEFAULT '',
    "os" TEXT NOT NULL DEFAULT '',
    "device" TEXT NOT NULL DEFAULT '',
    "durationMs" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RequestLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RequestLog_organizationId_createdAt_idx" ON "RequestLog"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "RequestLog_userId_createdAt_idx" ON "RequestLog"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "RequestLog_action_idx" ON "RequestLog"("action");

-- AddForeignKey
ALTER TABLE "RequestLog" ADD CONSTRAINT "RequestLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequestLog" ADD CONSTRAINT "RequestLog_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;
