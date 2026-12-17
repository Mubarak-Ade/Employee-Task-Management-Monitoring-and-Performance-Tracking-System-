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
  createDepartment,
  listDepartments,
  updateDepartment,
} from "./departments.controller.js";
import {
  createDepartmentBodySchema,
  departmentIdParamsSchema,
  listDepartmentsQuerySchema,
  updateDepartmentBodySchema,
} from "./departments.schemas.js";

export const departmentsRouter = Router();

departmentsRouter.use(requireAuth);

departmentsRouter.get(
  "/",
  requireAnyPermission(
    PERMISSIONS.DEPARTMENTS_VIEW_ALL,
    PERMISSIONS.DEPARTMENTS_VIEW_DEPARTMENT,
  ),
  validateQuery(listDepartmentsQuerySchema),
  listDepartments,
);

departmentsRouter.post(
  "/",
  requirePermission(PERMISSIONS.DEPARTMENTS_MANAGE),
  validateBody(createDepartmentBodySchema),
  createDepartment,
);

departmentsRouter.patch(
  "/:id",
  requirePermission(PERMISSIONS.DEPARTMENTS_MANAGE),
  validateParams(departmentIdParamsSchema),
  validateBody(updateDepartmentBodySchema),
  updateDepartment,
);
