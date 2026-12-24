import type { Request, Response } from "express";
import {
  sendCreated,
  sendSuccess,
} from "../../shared/http/api-response.js";
import type {
  AssignmentTimeEntriesParams,
  CreateManualTimeEntryBody,
  ListAssignmentTimeEntriesQuery,
} from "./time-entries.schemas.js";
import * as timeEntriesService from "./time-entries.service.js";

export async function listAssignmentTimeEntries(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as AssignmentTimeEntriesParams;
  const query = req.validatedQuery as ListAssignmentTimeEntriesQuery;
  const result = await timeEntriesService.listAssignmentTimeEntries(
    req.user!,
    id,
    query,
  );
  sendSuccess(
    res,
    { entries: result.entries, summary: result.summary },
    { meta: { pagination: result.pagination } },
  );
}

export async function createManualTimeEntry(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as AssignmentTimeEntriesParams;
  const entry = await timeEntriesService.createManualTimeEntry(
    req.user!,
    id,
    req.body as CreateManualTimeEntryBody,
  );
  sendCreated(res, entry);
}
