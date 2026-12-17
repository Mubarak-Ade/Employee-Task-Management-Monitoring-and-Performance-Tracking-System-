import type { Request, Response } from "express";
import {
  sendCreated,
  sendPaginated,
  sendSuccess,
} from "../../shared/http/api-response.js";
import type {
  CreateDepartmentBody,
  DepartmentIdParams,
  ListDepartmentsQuery,
  UpdateDepartmentBody,
} from "./departments.schemas.js";
import * as departmentsService from "./departments.service.js";

export async function listDepartments(
  req: Request,
  res: Response,
): Promise<void> {
  const query = req.validatedQuery as ListDepartmentsQuery;
  const result = await departmentsService.listDepartments(req.user!, query);
  sendPaginated(res, result.departments, result.pagination);
}

export async function createDepartment(
  req: Request,
  res: Response,
): Promise<void> {
  const department = await departmentsService.createDepartment(
    req.user!,
    req.body as CreateDepartmentBody,
  );
  sendCreated(res, department);
}

export async function updateDepartment(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as DepartmentIdParams;
  const department = await departmentsService.updateDepartment(
    req.user!,
    id,
    req.body as UpdateDepartmentBody,
  );
  sendSuccess(res, department);
}
