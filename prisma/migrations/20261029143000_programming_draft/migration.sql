CREATE TABLE "ProgrammingDraft" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "examId" UUID NOT NULL,
    "examQuestionId" UUID NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'python',
    "files" JSONB NOT NULL,
    "submittedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProgrammingDraft_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ProgrammingDraft_userId_examQuestionId_key" ON "ProgrammingDraft"("userId", "examQuestionId");
CREATE INDEX "ProgrammingDraft_organizationId_examId_idx" ON "ProgrammingDraft"("organizationId", "examId");

ALTER TABLE "ProgrammingDraft" ADD CONSTRAINT "ProgrammingDraft_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProgrammingDraft" ADD CONSTRAINT "ProgrammingDraft_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProgrammingDraft" ADD CONSTRAINT "ProgrammingDraft_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;
