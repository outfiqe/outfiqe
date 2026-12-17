import { HTTP_STATUS } from "#constants/http.constants.js";
import { DomainEvents, eventBus } from "#events/event-bus.js";
import { FollowTargetType } from "#generated/prisma/enums.js";
import { assertCanEngage } from "#lib/engagement-guard.utils.js";
import { buildCursorPage } from "#lib/pagination.utils.js";
import { isPubliclyVisiblePerson } from "#lib/person-visibility.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { brandRepository } from "#modules/brands/brand.repository.js";
import { leaderboardService } from "#modules/leaderboard/leaderboard.service.js";
import { userRepository } from "#modules/users/user.repository.js";

import { followRepository } from "./follow.repository.js";
import type {
  FollowTargetTypeParam,
  ListFollowersQuery,
  ListSuggestedCreatorsQuery,
} from "./follow.schemas.js";
import type {
  FollowersPage,
  FollowingPage,
  FollowResult,
  FollowTarget,
  SuggestedCreatorsPage,
} from "./follow.types.js";
import {
  toBrandFollowTarget,
  toFollowerView,
  toFollowTarget,
  toPrismaTargetType,
} from "./follow.utils.js";

const targetNotFoundError = (targetType: FollowTargetType): AppError => {
  const label = targetType === FollowTargetType.USER ? "User" : "Brand";
  return new AppError("NOT_FOUND", `${label} not found.`, HTTP_STATUS.NOT_FOUND);
};

const requireTarget = async (targetType: FollowTargetType, targetId: string): Promise<void> => {
  const exists =
    targetType === FollowTargetType.USER
      ? await userRepository.findById(targetId)
      : await brandRepository.findById(targetId);
  if (!exists) throw targetNotFoundError(targetType);
};

const isHiddenPerson = async (userId: string, viewerId: string | undefined): Promise<boolean> => {
  if (userId === viewerId) return false;
  const user = await userRepository.findById(userId);
  return user !== null && !isPubliclyVisiblePerson(user);
};

const requireShownTarget = async (
  targetType: FollowTargetType,
  targetId: string,
  viewerId: string | undefined,
): Promise<void> => {
  await requireTarget(targetType, targetId);
  if (targetType === FollowTargetType.USER && (await isHiddenPerson(targetId, viewerId))) {
    throw targetNotFoundError(targetType);
  }
};

export const followService = {
  async follow(
    followerId: string,
    targetTypeParam: FollowTargetTypeParam,
    targetId: string,
  ): Promise<FollowResult> {
    await assertCanEngage(followerId, {
      code: "ADMIN_CANNOT_FOLLOW",
      message:
        "Staff and rider accounts can't follow — this keeps follower counts and the leaderboard based on real audience activity.",
    });

    const targetType = toPrismaTargetType(targetTypeParam);
    if (targetType === FollowTargetType.USER && followerId === targetId) {
      throw new AppError(
        "CANNOT_SELF_FOLLOW",
        "You can't follow yourself.",
        HTTP_STATUS.BAD_REQUEST,
      );
    }

    await requireShownTarget(targetType, targetId, followerId);

    const { created, followerCount } = await followRepository.follow(
      followerId,
      targetType,
      targetId,
    );
    if (created) {
      const event =
        targetType === FollowTargetType.USER
          ? DomainEvents.USER_FOLLOWED
          : DomainEvents.BRAND_FOLLOWED;
      await eventBus.publish(event, { followerId, followingId: targetId });
      if (targetType === FollowTargetType.BRAND) {
        await leaderboardService.recordBrandFollowDelta(targetId, 1);
      }
    }

    return { following: true, followerCount };
  },

  async unfollow(
    followerId: string,
    targetTypeParam: FollowTargetTypeParam,
    targetId: string,
  ): Promise<FollowResult> {
    const targetType = toPrismaTargetType(targetTypeParam);
    await requireTarget(targetType, targetId);

    const { deleted, followerCount } = await followRepository.unfollow(
      followerId,
      targetType,
      targetId,
    );
    if (deleted) {
      const event =
        targetType === FollowTargetType.USER
          ? DomainEvents.USER_UNFOLLOWED
          : DomainEvents.BRAND_UNFOLLOWED;
      await eventBus.publish(event, { followerId, followingId: targetId });
      if (targetType === FollowTargetType.BRAND) {
        await leaderboardService.recordBrandFollowDelta(targetId, -1);
      }
    }

    return { following: false, followerCount };
  },

  async isFollowing(
    followerId: string,
    targetTypeParam: FollowTargetTypeParam,
    targetId: string,
  ): Promise<boolean> {
    return followRepository.isFollowing(followerId, toPrismaTargetType(targetTypeParam), targetId);
  },

  async suggestedCreators(
    userId: string,
    query: ListSuggestedCreatorsQuery,
  ): Promise<SuggestedCreatorsPage> {
    const { items, nextCursor } = await followRepository.suggestedCreators(userId, query);
    return { items: items.map(toFollowTarget), nextCursor };
  },

  async listFollowers(
    targetTypeParam: FollowTargetTypeParam,
    targetId: string,
    viewerId: string | undefined,
    query: ListFollowersQuery,
  ): Promise<FollowersPage> {
    const targetType = toPrismaTargetType(targetTypeParam);
    await requireShownTarget(targetType, targetId, viewerId);

    const rows = await followRepository.listFollowers(targetType, targetId, query);
    const { items: pagedRows, nextCursor } = buildCursorPage(
      rows,
      query.limit,
      (row) => row.followerId,
    );

    const followedIds = viewerId
      ? await followRepository.findFollowedAmong(
          viewerId,
          FollowTargetType.USER,
          pagedRows.map((row) => row.follower.id),
        )
      : new Set<string>();

    return {
      items: pagedRows.map((row) => toFollowerView(row.follower, followedIds.has(row.follower.id))),
      nextCursor,
    };
  },

  async listFollowing(
    userId: string,
    viewerId: string | undefined,
    query: ListFollowersQuery,
  ): Promise<FollowingPage> {
    if (await isHiddenPerson(userId, viewerId)) return { items: [], nextCursor: null };

    const rows = await followRepository.listFollowingRows(userId);
    const userIds = rows
      .filter((row) => row.followingType === FollowTargetType.USER)
      .map((row) => row.followingId);
    const brandIds = rows
      .filter((row) => row.followingType === FollowTargetType.BRAND)
      .map((row) => row.followingId);

    const [followedUsers, followedBrands] = await Promise.all([
      userRepository.findVisibleManyByIds(userIds, query.q),
      brandRepository.findManyByIds(brandIds, query.q),
    ]);
    const usersById = new Map(followedUsers.map((user) => [user.id, user]));
    const brandsById = new Map(followedBrands.map((brand) => [brand.id, brand]));

    const targets: FollowTarget[] = [];
    for (const row of rows) {
      if (row.followingType === FollowTargetType.USER) {
        const user = usersById.get(row.followingId);
        if (user) targets.push(toFollowTarget(user));
      } else {
        const brand = brandsById.get(row.followingId);
        if (brand) targets.push(toBrandFollowTarget(brand));
      }
    }

    const startIndex = query.cursor
      ? targets.findIndex((target) => target.id === query.cursor) + 1
      : 0;
    const page = targets.slice(startIndex, startIndex + query.limit);
    const hasMore = startIndex + query.limit < targets.length;

    return { items: page, nextCursor: hasMore ? (page.at(-1)?.id ?? null) : null };
  },
};
