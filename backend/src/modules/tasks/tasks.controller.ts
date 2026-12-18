import type { Request, Response } from "express";
import {
  sendCreated,
  sendPaginated,
  sendSuccess,
} from "../../shared/http/api-response.js";
import type {
  CancelTaskBody,
  CreateTaskBody,
  ListTasksQuery,
  TaskIdParams,
  UpdateTaskBody,
} from "./tasks.schemas.js";
import * as tasksService from "./tasks.service.js";

export async function listTasks(req: Request, res: Response): Promise<void> {
  const query = req.validatedQuery as ListTasksQuery;
  const result = await tasksService.listTasks(req.user!, query);
  sendPaginated(res, result.tasks, result.pagination);
}

export async function createTask(req: Request, res: Response): Promise<void> {
  const task = await tasksService.createTask(
    req.user!,
    req.body as CreateTaskBody,
  );
  sendCreated(res, task);
}

export async function getTask(req: Request, res: Response): Promise<void> {
  const { id } = req.validatedParams as TaskIdParams;
  const task = await tasksService.getTask(req.user!, id);
  sendSuccess(res, task);
}

export async function updateTask(req: Request, res: Response): Promise<void> {
  const { id } = req.validatedParams as TaskIdParams;
  const task = await tasksService.updateTask(
    req.user!,
    id,
    req.body as UpdateTaskBody,
  );
  sendSuccess(res, task);
}

export async function getTaskHistory(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as TaskIdParams;
  const history = await tasksService.getTaskHistory(req.user!, id);
  sendSuccess(res, history);
}

export async function cancelTask(req: Request, res: Response): Promise<void> {
  const { id } = req.validatedParams as TaskIdParams;
  const task = await tasksService.cancelTask(
    req.user!,
    id,
    req.body as CancelTaskBody,
  );
  sendSuccess(res, task);
}
