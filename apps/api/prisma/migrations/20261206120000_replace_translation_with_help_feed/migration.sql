-- AlterTable
ALTER TABLE "Answer" DROP COLUMN "language";

-- AlterTable
ALTER TABLE "Doubt" DROP COLUMN "language";

-- AlterTable
ALTER TABLE "User" DROP COLUMN "preferredLanguage";

-- DropTable
DROP TABLE "Translation";

