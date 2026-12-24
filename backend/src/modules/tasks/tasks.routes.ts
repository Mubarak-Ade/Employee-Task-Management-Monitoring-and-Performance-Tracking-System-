import { Router } from "express";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../../app/middleware/validate.js";
import {
  requireAnyPermission,
  requireAuth,
  requirePermission,
} from "../auth/auth.middleware.js";
import { PERMISSIONS } from "../auth/auth.permissions.js";
import {
  cancelTask,
  createTask,
  getTask,
  getTaskHistory,
  listTasks,
  updateTask,
} from "./tasks.controller.js";
import { addTaskAssignments } from "../task-assignments/task-assignments.controller.js";
import { addTaskAssignmentsBodySchema } from "../task-assignments/task-assignments.schemas.js";
import {
  cancelTaskBodySchema,
  createTaskBodySchema,
  listTasksQuerySchema,
  taskIdParamsSchema,
  updateTaskBodySchema,
} from "./tasks.schemas.js";

export const tasksRouter = Router();

tasksRouter.use(requireAuth);

tasksRouter.get(
  "/",
  requireAnyPermission(
    PERMISSIONS.TASKS_VIEW_ALL,
    PERMISSIONS.TASKS_VIEW_MANAGED,
    PERMISSIONS.TASKS_VIEW_ASSIGNED,
  ),
  validateQuery(listTasksQuerySchema),
  listTasks,
);

tasksRouter.post(
  "/",
  requirePermission(PERMISSIONS.TASKS_CREATE),
  requirePermission(PERMISSIONS.TASKS_ASSIGN),
  validateBody(createTaskBodySchema),
  createTask,
);

tasksRouter.get(
  "/:id",
  requireAnyPermission(
    PERMISSIONS.TASKS_VIEW_ALL,
    PERMISSIONS.TASKS_VIEW_MANAGED,
    PERMISSIONS.TASKS_VIEW_ASSIGNED,
  ),
  validateParams(taskIdParamsSchema),
  getTask,
);

tasksRouter.get(
  "/:id/history",
  requireAnyPermission(
    PERMISSIONS.TASKS_VIEW_ALL,
    PERMISSIONS.TASKS_VIEW_MANAGED,
    PERMISSIONS.TASKS_VIEW_ASSIGNED,
  ),
  validateParams(taskIdParamsSchema),
  getTaskHistory,
);

tasksRouter.post(
  "/:id/assignments",
  requirePermission(PERMISSIONS.TASKS_ASSIGN),
  validateParams(taskIdParamsSchema),
  validateBody(addTaskAssignmentsBodySchema),
  addTaskAssignments,
);

tasksRouter.patch(
  "/:id",
  requirePermission(PERMISSIONS.TASKS_UPDATE_MANAGED),
  validateParams(taskIdParamsSchema),
  validateBody(updateTaskBodySchema),
  updateTask,
);

tasksRouter.post(
  "/:id/cancel",
  requireAnyPermission(
    PERMISSIONS.TASKS_CANCEL_MANAGED,
    PERMISSIONS.TASKS_CANCEL_ANY,
  ),
  validateParams(taskIdParamsSchema),
  validateBody(cancelTaskBodySchema),
  cancelTask,
);
