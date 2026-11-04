CREATE TABLE "ExamRecording" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "examId" UUID NOT NULL,
    "attemptId" UUID NOT NULL,
    "bytes" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExamRecording_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ExamRecording_attemptId_key" ON "ExamRecording"("attemptId");

CREATE INDEX "ExamRecording_organizationId_examId_idx" ON "ExamRecording"("organizationId", "examId");

ALTER TABLE "ExamRecording" ADD CONSTRAINT "ExamRecording_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ExamRecording" ADD CONSTRAINT "ExamRecording_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ExamRecording" ADD CONSTRAINT "ExamRecording_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "ExamAttempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;
