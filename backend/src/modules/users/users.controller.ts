import type { Request, Response } from "express";
import {
  sendCreated,
  sendPaginated,
  sendSuccess,
} from "../../shared/http/api-response.js";
import type {
  CreateUserBody,
  ListUsersQuery,
  UpdateUserBody,
  UserIdParams,
} from "./users.schemas.js";
import * as usersService from "./users.service.js";

export async function listUsers(req: Request, res: Response): Promise<void> {
  const query = req.validatedQuery as ListUsersQuery;
  const result = await usersService.listUsers(req.user!, query);
  sendPaginated(res, result.users, result.pagination);
}

export async function getUser(req: Request, res: Response): Promise<void> {
  const { id } = req.validatedParams as UserIdParams;
  const user = await usersService.getUser(req.user!, id);
  sendSuccess(res, user);
}

export async function createUser(req: Request, res: Response): Promise<void> {
  const user = await usersService.createUser(
    req.user!,
    req.body as CreateUserBody,
  );
  sendCreated(res, user);
}

export async function updateUser(req: Request, res: Response): Promise<void> {
  const { id } = req.validatedParams as UserIdParams;
  const user = await usersService.updateUser(
    req.user!,
    id,
    req.body as UpdateUserBody,
  );
  sendSuccess(res, user);
}
