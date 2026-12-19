"use client";

import { cn } from "@/shared/lib/cn";

type CreatorProfileStatsProps = {
  postsCount: number;
  followerCount: number;
  followingCount: number;
  taggedPiecesCount: number;
  showsTaggedPieces: boolean;
  openFollowersModal: () => void;
  openFollowingModal: () => void;
};

export const CreatorProfileStats = ({
  postsCount,
  followerCount,
  followingCount,
  taggedPiecesCount,
  showsTaggedPieces,
  openFollowersModal,
  openFollowingModal,
}: CreatorProfileStatsProps) => (
  <div
    className={cn(
      "mt-3 grid gap-2 sm:mt-4 sm:flex sm:gap-6",
      showsTaggedPieces ? "grid-cols-4" : "grid-cols-3",
    )}
  >
    <div>
      <p className="font-display text-base font-extrabold text-foreground sm:text-lg">
        {postsCount}
      </p>
      <p className="text-[11px] text-muted-foreground sm:text-[11.5px]">Drops</p>
    </div>
    <button
      type="button"
      onClick={openFollowersModal}
      disabled={followerCount === 0}
      className="cursor-pointer text-left disabled:cursor-not-allowed"
    >
      <p className="font-display text-base font-extrabold text-foreground sm:text-lg">
        {followerCount.toLocaleString()}
      </p>
      <p className="text-[11px] text-muted-foreground sm:text-[11.5px]">Followers</p>
    </button>
    <button
      type="button"
      onClick={openFollowingModal}
      disabled={followingCount === 0}
      className="cursor-pointer text-left disabled:cursor-not-allowed"
    >
      <p className="font-display text-base font-extrabold text-foreground sm:text-lg">
        {followingCount.toLocaleString()}
      </p>
      <p className="text-[11px] text-muted-foreground sm:text-[11.5px]">Following</p>
    </button>
    {showsTaggedPieces && (
      <div>
        <p className="font-display text-base font-extrabold text-foreground sm:text-lg">
          {taggedPiecesCount}
        </p>
        <p className="text-[11px] leading-tight text-muted-foreground sm:text-[11.5px]">
          Tagged pieces
        </p>
      </div>
    )}
  </div>
);
