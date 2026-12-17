-- AlterTable
ALTER TABLE "organizations" ADD COLUMN     "trial_staff_seats" INTEGER,
ADD COLUMN     "trial_granted_by_id" UUID,
ADD COLUMN     "trial_granted_at" TIMESTAMP(3),
ADD COLUMN     "trial_ended_early_at" TIMESTAMP(3),
ADD COLUMN     "trial_seats_trimmed_at" TIMESTAMP(3);

-- AddForeignKey
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_trial_granted_by_id_fkey" FOREIGN KEY ("trial_granted_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddCheckConstraint
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_trial_staff_seats_check" CHECK ("trial_staff_seats" IS NULL OR "trial_staff_seats" BETWEEN 1 AND 50);
