import type { Request, Response } from "express";
import {
  sendCreated,
  sendSuccess,
} from "../../shared/http/api-response.js";
import type {
  CreateTimeAdjustmentBody,
  DecideTimeAdjustmentBody,
  TimeAdjustmentParams,
  TimeEntryAdjustmentParams,
} from "./time-adjustments.schemas.js";
import * as timeAdjustmentsService from "./time-adjustments.service.js";

export async function listTimeEntryAdjustments(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as TimeEntryAdjustmentParams;
  const adjustments =
    await timeAdjustmentsService.listTimeEntryAdjustments(req.user!, id);
  sendSuccess(res, adjustments);
}

export async function createTimeAdjustment(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as TimeEntryAdjustmentParams;
  const adjustment = await timeAdjustmentsService.createTimeAdjustment(
    req.user!,
    id,
    req.body as CreateTimeAdjustmentBody,
  );
  sendCreated(res, adjustment);
}

export async function decideTimeAdjustment(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as TimeAdjustmentParams;
  const adjustment = await timeAdjustmentsService.decideTimeAdjustment(
    req.user!,
    id,
    req.body as DecideTimeAdjustmentBody,
  );
  sendSuccess(res, adjustment);
}
