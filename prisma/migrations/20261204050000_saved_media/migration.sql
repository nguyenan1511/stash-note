-- CreateTable
CREATE TABLE "SavedMedia" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "watched" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SavedMedia_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SavedMedia_userId_watched_createdAt_idx" ON "SavedMedia"("userId", "watched", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SavedMedia_userId_url_key" ON "SavedMedia"("userId", "url");

-- AddForeignKey
ALTER TABLE "SavedMedia" ADD CONSTRAINT "SavedMedia_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
