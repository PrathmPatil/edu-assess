ALTER TABLE "Exam" ADD COLUMN "restrictCopyPaste" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Exam" ADD COLUMN "requireCamera" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Exam" ADD COLUMN "requireMicrophone" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Exam" ADD COLUMN "restrictTabChange" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "SittingSignal" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "examId" UUID NOT NULL,
    "attemptId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SittingSignal_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SittingSignal_organizationId_examId_createdAt_idx" ON "SittingSignal"("organizationId", "examId", "createdAt");
CREATE INDEX "SittingSignal_attemptId_kind_idx" ON "SittingSignal"("attemptId", "kind");

ALTER TABLE "SittingSignal" ADD CONSTRAINT "SittingSignal_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SittingSignal" ADD CONSTRAINT "SittingSignal_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SittingSignal" ADD CONSTRAINT "SittingSignal_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "ExamAttempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;
