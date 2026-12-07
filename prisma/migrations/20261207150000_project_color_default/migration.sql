-- Project colours were picked at random and never shown; now that they tint the project icon, start everyone on
-- "default" (no colour) and let people pick one themselves.
ALTER TABLE "Project" ALTER COLUMN "color" SET DEFAULT 'default';
UPDATE "Project" SET "color" = 'default';
