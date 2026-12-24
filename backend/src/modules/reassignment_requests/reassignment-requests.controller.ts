import type { Request, Response } from "express";
import {
  sendCreated,
  sendPaginated,
  sendSuccess,
} from "../../shared/http/api-response.js";
import type {
  CreateReassignmentRequestBody,
  DecideReassignmentRequestBody,
  ListReassignmentRequestsQuery,
  ReassignmentRequestIdParams,
} from "./reassignment-requests.schemas.js";
import * as reassignmentRequestsService from "../reassignment_requests/reassignment-requests.service.js";

export async function createReassignmentRequest(
  req: Request,
  res: Response,
): Promise<void> {
  const created = await reassignmentRequestsService.createReassignmentRequest(
    req.user!,
    req.body as CreateReassignmentRequestBody,
  );
  sendCreated(res, created);
}

export async function listReassignmentRequests(
  req: Request,
  res: Response,
): Promise<void> {
  const query = req.validatedQuery as ListReassignmentRequestsQuery;
  const result = await reassignmentRequestsService.listReassignmentRequests(
    req.user!,
    query,
  );
  sendPaginated(res, result.requests, result.pagination);
}

export async function decideReassignmentRequest(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as ReassignmentRequestIdParams;
  const decided = await reassignmentRequestsService.decideReassignmentRequest(
    req.user!,
    id,
    req.body as DecideReassignmentRequestBody,
  );
  sendSuccess(res, decided);
}
