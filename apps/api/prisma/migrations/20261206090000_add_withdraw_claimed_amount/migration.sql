ALTER TABLE "withdraw_requests" ADD COLUMN "claimed_amount" INTEGER;

UPDATE "withdraw_requests" AS request
SET "claimed_amount" = GREATEST(
  request."amount",
  (
    SELECT COALESCE(
      SUM(COALESCE(commission."amount", payout."net_amount", offer."amount", earning."amount")),
      0
    )
    FROM "withdraw_request_ledger_entries" AS entry
    LEFT JOIN "creator_commissions" AS commission ON commission."id" = entry."creator_commission_id"
    LEFT JOIN "brand_payouts" AS payout ON payout."id" = entry."brand_payout_id"
    LEFT JOIN "outfit_offers" AS offer ON offer."id" = entry."outfit_offer_id"
    LEFT JOIN "rider_earnings" AS earning ON earning."id" = entry."rider_earning_id"
    WHERE entry."withdraw_request_id" = request."id"
  )
)
WHERE request."status" = 'PAID';

ALTER TABLE "withdraw_requests"
ADD CONSTRAINT "withdraw_requests_claimed_amount_not_negative" CHECK ("claimed_amount" >= 0);
