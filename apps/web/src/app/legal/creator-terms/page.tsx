import {
  MUSE_APPLICATION_MAX_PHOTOS,
  MUSE_APPLICATION_MIN_PHOTOS,
  MUSE_APPLICATION_PHOTO_RETENTION_DAYS,
  MUSE_REAPPLY_COOLDOWN_DAYS,
} from "@outfiqe/utils";
import type { Metadata } from "next";
import Link from "next/link";

import { LegalDocument } from "@/features/marketing";
import { PolicyPage } from "@/features/policies/components/PolicyPage";
import { buildPageMetadata } from "@/shared/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Muse & affiliate terms",
  description:
    "The terms for Outfiqe muses: applying, fashion content requirements, keeping muse status, content use, which sales earn a commission, when commissions are paid, and what isn't allowed.",
  path: "/legal/creator-terms",
  noIndex: true,
});

const CreatorTermsPage = () => (
  <PolicyPage
    documentType="CREATOR_TERMS"
    breadcrumbs={[
      { name: "Home", path: "/" },
      { name: "Legal", path: "/legal/creator-terms" },
      { name: "Muse & affiliate terms", path: "/legal/creator-terms" },
    ]}
  >
    <LegalDocument
      title="Muse & affiliate terms"
      summary="These terms apply to people applying to become an Outfiqe muse and to approved muses, in addition to the general terms of service."
      lastReviewed="[NEEDS INPUT: effective date]"
      status="draft"
    >
      <h2>1. Applying to become a muse</h2>
      <ul>
        <li>
          You apply with the muse application form, either with a public social media profile that
          shows your fashion content or with {MUSE_APPLICATION_MIN_PHOTOS} to{" "}
          {MUSE_APPLICATION_MAX_PHOTOS} photos of you wearing outfits you put together. Our team
          reviews every application by hand. Follower count alone doesn&apos;t decide it.
        </li>
        <li>
          Everything you send must be accurate and your own. Only submit a social profile you own or
          are allowed to submit, and only photos you own or have the right to use. Everyone in your
          photos must agree to appear.
        </li>
        <li>
          We use what you send only to review your application. Photos from an application that is
          rejected or withdrawn are deleted after {MUSE_APPLICATION_PHOTO_RETENTION_DAYS} days.
        </li>
        <li>
          You can have one application open at a time. If your application is rejected, you can
          apply again after {MUSE_REAPPLY_COOLDOWN_DAYS} days. Applying from a second account to get
          around a decision is not allowed.
        </li>
        <li>
          You must be at least <strong>[NEEDS INPUT: minimum age]</strong>.
        </li>
      </ul>

      <h2>2. Fashion content requirements</h2>
      <ul>
        <li>
          As a muse, you publish content mainly about fashion: outfits, clothing, styling, outfit
          combinations, fashion inspiration and the products you wear.
        </li>
        <li>
          Random, unrelated, promotional or non-fashion content must not be posted as muse content.
        </li>
        <li>Keep the quality and relevance of your fashion content consistent.</li>
        <li>
          Your content must be authentic. Don&apos;t misrepresent products, brands, outfits or
          styling, and don&apos;t post content made to mislead or impersonate someone else.
        </li>
        <li>
          Follow the <Link href="/legal/community-guidelines">community guidelines</Link>. Outfiqe
          may review your content and act if it repeatedly doesn&apos;t follow these requirements.
        </li>
      </ul>

      <h2>3. Keeping your muse status</h2>
      <p>
        Becoming a muse isn&apos;t a one-time approval. You&apos;re expected to keep following these
        content requirements for as long as you take part. Repeatedly not following them, or
        breaking these terms, may lead to a warning, a temporary suspension, or removal of your muse
        status, depending on how serious and how frequent it is.
      </p>

      <h2>4. Your looks and tags</h2>
      <ul>
        <li>
          Your looks must show real products that are on Outfiqe, worn or styled by you, or by
          others with their permission.
        </li>
        <li>
          You must own the photos you post, or have the right to use them, and everyone in them must
          agree to appear.
        </li>
        <li>
          Only tag the exact product you are wearing. Each brand reviews tags on its products before
          they go live, and may reject a tag or mark you as trusted.
        </li>
        <li>You must not post misleading, offensive, infringing or unlawful content.</li>
      </ul>

      <h2>5. Your content and how Outfiqe uses it</h2>
      <ul>
        <li>You keep ownership of your photos and looks.</li>
        <li>
          You allow Outfiqe to show, resize and recommend your looks inside Outfiqe, for example in
          Explore, on product pages and in search. This is part of taking part as a muse.
        </li>
        <li>
          Outfiqe only features your content in marketing outside the platform, such as ads or our
          social media posts, if you opted in to that. You can opt in when you apply and withdraw
          that permission at any time by contacting us. Any paid advertising use beyond that needs
          your separate agreement.
        </li>
      </ul>

      <h2>6. Which sales earn a commission</h2>
      <ul>
        <li>
          A sale is yours when a shopper taps an approved tag on your look, or opens one of your
          share links, and then buys within 7 days. A link for one product only counts for that
          product. A general link counts for anything the shopper buys.
        </li>
        <li>If more than one muse qualifies, the most recent tap or link earns the commission.</li>
        <li>Buying through your own tag or link never earns a commission.</li>
        <li>
          Each commission is a fixed amount based on the price of the piece sold. Outfiqe may change
          these amounts, but a change never affects a commission already recorded. Your Earnings
          page shows the amount for every sale.
        </li>
      </ul>

      <h2>7. When commissions are paid</h2>
      <ul>
        <li>
          A commission is pending until the order is delivered and the 7-day return window has
          passed. It then becomes available to withdraw.
        </li>
        <li>
          If the order is cancelled, refunded or returned before the commission is paid out, the
          commission is removed.
        </li>
        <li>
          Withdrawals go to a verified bank account. An account is verified from your bank QR code
          or, if that doesn&apos;t match, by our team. The minimum amount, how often you can
          withdraw and the processing time are shown on your Withdraw page.
        </li>
        <li>
          Outfiqe may hold, reverse or remove commissions linked to fraud, manipulation or a breach
          of these terms.
        </li>
        <li>
          You are responsible for any tax on your earnings.{" "}
          <strong>[NEEDS INPUT: withholding-tax treatment and any documents required.]</strong>
        </li>
      </ul>

      <h2>8. What isn&apos;t allowed</h2>
      <ul>
        <li>Faking or inflating taps, clicks, sales, reviews or rankings in any way.</li>
        <li>Buying through your own account, or an account linked to you, to earn commission.</li>
        <li>Paid or fake engagement, or hiding that you were paid or gifted a product.</li>
        <li>Using Outfiqe&apos;s brand or another person&apos;s content without permission.</li>
      </ul>

      <h2>9. Your status</h2>
      <p>
        You take part as an independent person, not as an employee or agent of Outfiqe. These terms
        don&apos;t create a partnership or job.
      </p>

      <h2>10. Changes and ending the programme</h2>
      <p>
        Outfiqe may update these terms and commission amounts, and may end the muse programme or
        your place in it. Commissions that are already available at that point will still be paid,
        under the withdrawal rules.
      </p>
    </LegalDocument>
  </PolicyPage>
);

export default CreatorTermsPage;
