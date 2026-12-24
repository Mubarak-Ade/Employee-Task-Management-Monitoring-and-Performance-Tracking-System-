import type { Request, Response } from "express";
import { sendCreated, sendSuccess } from "../../shared/http/api-response.js";
import {
  getTaskReportReviews as getTaskReportReviewsService,
  listTaskReports as listTaskReportsService,
  reviewTaskReport as reviewTaskReportService,
  submitTaskReport as submitTaskReportService,
} from "./task-reports.service.js";
import type {
  AssignmentReportsParams,
  ReviewTaskReportBody,
  SubmitTaskReportBody,
  TaskReportParams,
} from "./task-reports.schemas.js";

export async function submitTaskReport(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as AssignmentReportsParams;
  const report = await submitTaskReportService(
    req.user!,
    id,
    req.body as SubmitTaskReportBody,
  );
  sendCreated(res, report);
}

export async function listTaskReports(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as AssignmentReportsParams;
  const reports = await listTaskReportsService(req.user!, id);
  sendSuccess(res, reports);
}

export async function reviewTaskReport(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as TaskReportParams;
  const report = await reviewTaskReportService(
    req.user!,
    id,
    req.body as ReviewTaskReportBody,
  );
  sendCreated(res, report);
}

export async function getTaskReportReviews(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as TaskReportParams;
  const reviews = await getTaskReportReviewsService(req.user!, id);
  sendSuccess(res, reviews);
}
