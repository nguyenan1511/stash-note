-- Key for end-to-end encrypted content, wrapped with the user's master key on their device (docs/e2e-encryption-plan.md)
ALTER TABLE "User" ADD COLUMN "encContentKey" TEXT;
