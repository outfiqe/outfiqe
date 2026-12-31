import { Router } from "express";

import { crmWriteRateLimit } from "#middlewares/crm-rate-limit.js";
import { requireAuth } from "#middlewares/require-auth.js";
import { validate } from "#middlewares/validate.js";
import { requirePermission, resolveTenant } from "#modules/crm-access/crm-access.middleware.js";
import { requireAdvancedCrmFeatures } from "#modules/crm-billing/crm-billing.middleware.js";

import { crmActivitiesController } from "./crm-activities.controller.js";
import {
  activityIdParamsSchema,
  countTasksQuerySchema,
  createActivitySchema,
  createTaskSchema,
  listTasksQuerySchema,
  subjectQuerySchema,
  taskIdParamsSchema,
  timelineQuerySchema,
  updateTaskSchema,
} from "./crm-activities.schemas.js";

const ACTIVITIES_READ = "activities:read";
const ACTIVITIES_WRITE = "activities:write";
const TASKS_READ = "tasks:read";
const TASKS_WRITE = "tasks:write";

const tenantChain = [resolveTenant, requireAuth, requireAdvancedCrmFeatures] as const;
const writeChain = [...tenantChain, crmWriteRateLimit] as const;

export const crmActivitiesRoutes = Router();

crmActivitiesRoutes.get(
  "/timeline",
  ...tenantChain,
  requirePermission(ACTIVITIES_READ),
  validate({ query: timelineQuerySchema }),
  crmActivitiesController.getTimeline,
);

crmActivitiesRoutes.get(
  "/activities",
  ...tenantChain,
  requirePermission(ACTIVITIES_READ),
  validate({ query: subjectQuerySchema }),
  crmActivitiesController.listActivities,
);
crmActivitiesRoutes.post(
  "/activities",
  ...writeChain,
  requirePermission(ACTIVITIES_WRITE),
  validate({ body: createActivitySchema }),
  crmActivitiesController.logActivity,
);
crmActivitiesRoutes.delete(
  "/activities/:activityId",
  ...writeChain,
  requirePermission(ACTIVITIES_WRITE),
  validate({ params: activityIdParamsSchema }),
  crmActivitiesController.deleteActivity,
);

crmActivitiesRoutes.get(
  "/tasks",
  ...tenantChain,
  requirePermission(TASKS_READ),
  validate({ query: listTasksQuerySchema }),
  crmActivitiesController.listTasks,
);
crmActivitiesRoutes.get(
  "/tasks/counts",
  ...tenantChain,
  requirePermission(TASKS_READ),
  validate({ query: countTasksQuerySchema }),
  crmActivitiesController.countTasks,
);
crmActivitiesRoutes.get(
  "/tasks/assignees",
  ...tenantChain,
  requirePermission(TASKS_WRITE),
  crmActivitiesController.listTaskAssignees,
);
crmActivitiesRoutes.post(
  "/tasks",
  ...writeChain,
  requirePermission(TASKS_WRITE),
  validate({ body: createTaskSchema }),
  crmActivitiesController.createTask,
);
crmActivitiesRoutes.patch(
  "/tasks/:taskId",
  ...writeChain,
  requirePermission(TASKS_WRITE),
  validate({ params: taskIdParamsSchema, body: updateTaskSchema }),
  crmActivitiesController.updateTask,
);
crmActivitiesRoutes.delete(
  "/tasks/:taskId",
  ...writeChain,
  requirePermission(TASKS_WRITE),
  validate({ params: taskIdParamsSchema }),
  crmActivitiesController.deleteTask,
);
