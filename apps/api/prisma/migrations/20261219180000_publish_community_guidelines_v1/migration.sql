INSERT INTO "policy_versions" (
  "id", "document_type", "version_number", "title", "body", "change_summary",
  "requires_reacceptance", "status", "effective_at", "published_at", "published_by_id",
  "created_by_id", "created_at", "updated_at"
)
SELECT
  gen_random_uuid(), 'COMMUNITY_GUIDELINES', 1, 'Community Guidelines', $community_guidelines_v1$Outfiqe is a place to share what you wear, find your style and shop it. These guidelines keep it useful and safe. They are part of our Terms of Use.

## 1. Post your own outfits
Share photos you took, or that were taken of you, with permission. Don't repost other people's photos, brand campaign images, magazine pages or pictures you found online. We check uploads for copies, and reposted photos come down.

## 2. Keep it about fashion
Looks, outfits, styling, accessories, beauty that goes with an outfit. Memes, news, selfies with no outfit in view, and unrelated products don't belong here.

## 3. Respect the people in your photos
Only post people who agreed to be posted. Don't post children who aren't yours, and never post a child in a way that sexualises or endangers them.

## 4. No nudity or sexual content
Swimwear and lingerie are fine when shown as clothing. Nudity, sexual poses and sexual content are not.

## 5. No harassment, bullying or hate
Don't insult, threaten, shame bodies or attack people for their caste, ethnicity, religion, gender, sexuality, disability, region or appearance.

## 6. No violence or dangerous acts
No threats, glorified violence, self-harm content or dangerous challenges. If someone is in danger, contact local emergency services.

## 7. Be honest about products
Tag the item that's actually in the photo. Say when a brand paid you or gave you the product. No fake reviews, no counterfeits sold or promoted as real, and no misleading prices or claims.

## 8. No spam or scams
No fake accounts, bought followers, mass comments, engagement trading, outside links meant to trick people, or asking for payment outside Outfiqe.

## 9. Respect others' rights
Don't use other people's logos, designs, photos or names in a way that copies them or misleads buyers.

## 10. Follow the law
Don't post anything that breaks the law in Nepal.

## When something breaks these rules
- Anyone can report a post, comment or product from its menu. Content that gets several reports may be hidden while we look at it.
- We remove what breaks the rules and tell you why.
- 3 upheld removals in 90 days means a 14-day break from posting. Serious or repeated breaches can lead to suspension.
- You can ask us to look again if you think we got it wrong.

We will update these guidelines as Outfiqe grows. When we do, we'll show you what changed and ask you to accept the new version before you next post.$community_guidelines_v1$, 'First published version.',
  false, 'PUBLISHED', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, NULL,
  '00000000-0000-0000-0000-000000000000', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (
  SELECT 1 FROM "policy_versions" WHERE "document_type" = 'COMMUNITY_GUIDELINES'
);
