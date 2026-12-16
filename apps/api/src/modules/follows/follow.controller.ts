import type { Request, Response } from "express";

import { sendSuccess } from "#lib/api-response.utils.js";
import { getAuthPrincipal, requireAuthPrincipal } from "#middlewares/require-auth.js";
import { validated } from "#middlewares/validate.js";

import type {
  FollowingUserIdParam,
  FollowParams,
  ListFollowersQuery,
  ListSuggestedCreatorsQuery,
} from "./follow.schemas.js";
import { followService } from "./follow.service.js";

export const followController = {
  async follow(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const { targetType, targetId } = validated.params<FollowParams>(res);

    const followResult = await followService.follow(userId, targetType, targetId);
    sendSuccess(res, followResult, "Followed.");
  },

  async unfollow(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const { targetType, targetId } = validated.params<FollowParams>(res);

    const unfollowResult = await followService.unfollow(userId, targetType, targetId);
    sendSuccess(res, unfollowResult, "Unfollowed.");
  },

  async suggestedCreators(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const query = validated.query<ListSuggestedCreatorsQuery>(res);
    const { items, nextCursor } = await followService.suggestedCreators(userId, query);
    sendSuccess(res, { creators: items, nextCursor }, "Suggested muses.");
  },

  async listFollowers(_req: Request, res: Response) {
    const { targetType, targetId } = validated.params<FollowParams>(res);
    const query = validated.query<ListFollowersQuery>(res);
    const principal = getAuthPrincipal(res);

    const page = await followService.listFollowers(targetType, targetId, principal?.userId, query);
    sendSuccess(res, page, "Followers.");
  },

  async listFollowing(_req: Request, res: Response) {
    const { userId } = validated.params<FollowingUserIdParam>(res);
    const query = validated.query<ListFollowersQuery>(res);

    const page = await followService.listFollowing(userId, getAuthPrincipal(res)?.userId, query);
    sendSuccess(res, page, "Following.");
  },
};
