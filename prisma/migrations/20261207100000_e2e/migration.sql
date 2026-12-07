-- End-to-end encryption, phases 2–6 (docs/e2e-encryption-plan.md)

-- Key pair for receiving shares (private key encrypted on the user's device)
ALTER TABLE "User" ADD COLUMN "publicKey" TEXT,
ADD COLUMN "encPrivateKey" TEXT;

-- Encrypted copies for the people a note / task list is shared with
ALTER TABLE "ItemShare" ADD COLUMN "data" TEXT NOT NULL DEFAULT '',
ADD COLUMN "wrapped" TEXT NOT NULL DEFAULT '',
ADD COLUMN "ownerKey" TEXT NOT NULL DEFAULT '';

ALTER TABLE "TaskListShare" ADD COLUMN "data" TEXT NOT NULL DEFAULT '',
ADD COLUMN "wrapped" TEXT NOT NULL DEFAULT '',
ADD COLUMN "ownerKey" TEXT NOT NULL DEFAULT '';

-- Per-file key; files are uploaded encrypted
ALTER TABLE "FileBlob" ADD COLUMN "key" TEXT;

-- Saved links are ciphertext now, so the server can't tell duplicates apart (the browser does)
DROP INDEX "SavedMedia_userId_url_key";

-- Link previews are no longer stored on the server
DROP TABLE "LinkMeta";
