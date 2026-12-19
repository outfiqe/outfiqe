import { Router } from "express";

import { CLICK_TRACKING_LIMIT } from "#constants/request-limits.constants.js";
import { optionalAuth } from "#middlewares/optional-auth.js";
import { rateLimit } from "#middlewares/rate-limit.js";
import { getAuthPrincipal, requireAuth } from "#middlewares/require-auth.js";
import { validate } from "#middlewares/validate.js";
import { CONTENT_MODERATE_PERMISSION_KEY } from "#modules/platform-access/platform-access.constants.js";
import { requirePlatformRole } from "#modules/platform-access/platform-access.middleware.js";

import {
  COMMENT_RATE_LIMIT_MAX_REQUESTS,
  COMMENT_RATE_LIMIT_WINDOW_MS,
  CREATE_RATE_LIMIT_MAX_REQUESTS,
  CREATE_RATE_LIMIT_WINDOW_MS,
  VIEW_RATE_LIMIT_MAX_REQUESTS,
  VIEW_RATE_LIMIT_WINDOW_MS,
} from "./creator-look.constants.js";
import { creatorLookController } from "./creator-look.controller.js";
import {
  adminListLooksQuerySchema,
  autocompleteQuerySchema,
  commentIdParamsSchema,
  commentsQuerySchema,
  createCommentSchema,
  createCreatorLookSchema,
  createReplySchema,
  feedQuerySchema,
  listCreatorLooksQuerySchema,
  listSavedQuerySchema,
  lookIdParamsSchema,
  recordViewSchema,
  repliesQuerySchema,
  searchCreatorLooksQuerySchema,
  setLookDiscoverySchema,
  tagClickParamsSchema,
  tagClickSchema,
  updateCreatorLookSchema,
} from "./creator-look.schemas.js";

const recordViewRateLimit = rateLimit({
  namespace: "creator-look-view",
  windowMs: VIEW_RATE_LIMIT_WINDOW_MS,
  max: VIEW_RATE_LIMIT_MAX_REQUESTS,
  keyGenerator: (req) => req.ip,
});

const tagClickRateLimit = rateLimit({
  namespace: "creator-look-tag-click",
  windowMs: CLICK_TRACKING_LIMIT.WINDOW_MS,
  max: CLICK_TRACKING_LIMIT.MAX_REQUESTS,
  keyGenerator: (req) => req.ip,
});

const commentRateLimit = rateLimit({
  namespace: "creator-look-comment",
  windowMs: COMMENT_RATE_LIMIT_WINDOW_MS,
  max: COMMENT_RATE_LIMIT_MAX_REQUESTS,
  keyGenerator: (_req, res) => getAuthPrincipal(res)?.userId,
});

const createLookRateLimit = rateLimit({
  namespace: "creator-look-create",
  windowMs: CREATE_RATE_LIMIT_WINDOW_MS,
  max: CREATE_RATE_LIMIT_MAX_REQUESTS,
  keyGenerator: (_req, res) => getAuthPrincipal(res)?.userId,
});

export const creatorLookRoutes = Router();

/*  
  Static/prefixed paths first — Express would otherwise never reach them once a
  "/:lookId"-shaped route below matched the same segment.
 */
creatorLookRoutes.get(
  "/feed",
  optionalAuth,
  validate({ query: feedQuerySchema }),
  creatorLookController.feed,
);
creatorLookRoutes.get("/tags/trending", creatorLookController.trendingTags);
creatorLookRoutes.get("/limits", creatorLookController.limits);
creatorLookRoutes.get(
  "/autocomplete",
  validate({ query: autocompleteQuerySchema }),
  creatorLookController.autocomplete,
);
creatorLookRoutes.get(
  "/search",
  optionalAuth,
  validate({ query: searchCreatorLooksQuerySchema }),
  creatorLookController.search,
);
creatorLookRoutes.get(
  "/saved",
  requireAuth,
  validate({ query: listSavedQuerySchema }),
  creatorLookController.listSaved,
);
creatorLookRoutes.get(
  "/admin",
  ...requirePlatformRole(CONTENT_MODERATE_PERMISSION_KEY),
  validate({ query: adminListLooksQuerySchema }),
  creatorLookController.adminList,
);

creatorLookRoutes.get(
  "/",
  validate({ query: listCreatorLooksQuerySchema }),
  creatorLookController.listFeatured,
);
creatorLookRoutes.post(
  "/",
  requireAuth,
  createLookRateLimit,
  validate({ body: createCreatorLookSchema }),
  creatorLookController.create,
);

creatorLookRoutes.get(
  "/:lookId",
  requireAuth,
  validate({ params: lookIdParamsSchema }),
  creatorLookController.getOwn,
);
creatorLookRoutes.patch(
  "/:lookId/discovery",
  ...requirePlatformRole(CONTENT_MODERATE_PERMISSION_KEY),
  validate({ params: lookIdParamsSchema, body: setLookDiscoverySchema }),
  creatorLookController.setDiscoveryStatus,
);
creatorLookRoutes.get(
  "/:lookId/public",
  optionalAuth,
  validate({ params: lookIdParamsSchema }),
  creatorLookController.getPublic,
);
creatorLookRoutes.patch(
  "/:lookId",
  requireAuth,
  validate({ params: lookIdParamsSchema, body: updateCreatorLookSchema }),
  creatorLookController.update,
);
creatorLookRoutes.delete(
  "/:lookId",
  requireAuth,
  validate({ params: lookIdParamsSchema }),
  creatorLookController.remove,
);

creatorLookRoutes.post(
  "/:lookId/like",
  requireAuth,
  validate({ params: lookIdParamsSchema }),
  creatorLookController.like,
);
creatorLookRoutes.delete(
  "/:lookId/like",
  requireAuth,
  validate({ params: lookIdParamsSchema }),
  creatorLookController.unlike,
);
creatorLookRoutes.post(
  "/:lookId/save",
  requireAuth,
  validate({ params: lookIdParamsSchema }),
  creatorLookController.save,
);
creatorLookRoutes.delete(
  "/:lookId/save",
  requireAuth,
  validate({ params: lookIdParamsSchema }),
  creatorLookController.unsave,
);

creatorLookRoutes.get(
  "/:lookId/comments",
  validate({ params: lookIdParamsSchema, query: commentsQuerySchema }),
  creatorLookController.listComments,
);
creatorLookRoutes.post(
  "/:lookId/comments",
  requireAuth,
  commentRateLimit,
  validate({ params: lookIdParamsSchema, body: createCommentSchema }),
  creatorLookController.addComment,
);
creatorLookRoutes.delete(
  "/:lookId/comments/:commentId",
  requireAuth,
  validate({ params: commentIdParamsSchema }),
  creatorLookController.removeComment,
);

creatorLookRoutes.get(
  "/:lookId/comments/:commentId/replies",
  validate({ params: commentIdParamsSchema, query: repliesQuerySchema }),
  creatorLookController.listReplies,
);
creatorLookRoutes.post(
  "/:lookId/comments/:commentId/replies",
  requireAuth,
  commentRateLimit,
  validate({ params: commentIdParamsSchema, body: createReplySchema }),
  creatorLookController.addReply,
);

creatorLookRoutes.post(
  "/:lookId/tags/:productId/click",
  tagClickRateLimit,
  optionalAuth,
  validate({ params: tagClickParamsSchema, body: tagClickSchema }),
  creatorLookController.recordTagClick,
);

creatorLookRoutes.post(
  "/:lookId/views",
  optionalAuth,
  validate({ params: lookIdParamsSchema, body: recordViewSchema }),
  recordViewRateLimit,
  creatorLookController.recordView,
);
