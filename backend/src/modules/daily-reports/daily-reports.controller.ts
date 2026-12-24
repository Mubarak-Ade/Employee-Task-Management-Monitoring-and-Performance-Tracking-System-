import type { Request, Response } from "express";
import {
  sendCreated,
  sendPaginated,
  sendSuccess,
} from "../../shared/http/api-response.js";
import {
  createDailyReport as createDailyReportService,
  getDailyReportDetail as getDailyReportDetailService,
  getDailyReportReviews as getDailyReportReviewsService,
  listDailyReports as listDailyReportsService,
  reviewDailyReport as reviewDailyReportService,
  submitDailyReport as submitDailyReportService,
  updateDailyReport as updateDailyReportService,
} from "./daily-reports.service.js";
import type {
  CreateDailyReportBody,
  DailyReportIdParams,
  ListDailyReportsQuery,
  ReviewDailyReportBody,
  UpdateDailyReportBody,
} from "./daily-reports.schemas.js";

export async function createDailyReport(
  req: Request,
  res: Response,
): Promise<void> {
  const report = await createDailyReportService(
    req.user!,
    req.body as CreateDailyReportBody,
  );
  sendCreated(res, report);
}

export async function updateDailyReport(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as DailyReportIdParams;
  const report = await updateDailyReportService(
    req.user!,
    id,
    req.body as UpdateDailyReportBody,
  );
  sendSuccess(res, report);
}

export async function submitDailyReport(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as DailyReportIdParams;
  const report = await submitDailyReportService(req.user!, id);
  sendSuccess(res, report);
}

export async function listDailyReports(
  req: Request,
  res: Response,
): Promise<void> {
  const query = req.validatedQuery as ListDailyReportsQuery;
  const result = await listDailyReportsService(req.user!, query);
  sendPaginated(res, result.reports, result.pagination);
}

export async function getDailyReportDetail(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as DailyReportIdParams;
  const report = await getDailyReportDetailService(req.user!, id);
  sendSuccess(res, report);
}

export async function reviewDailyReport(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as DailyReportIdParams;
  const report = await reviewDailyReportService(
    req.user!,
    id,
    req.body as ReviewDailyReportBody,
  );
  sendCreated(res, report);
}

export async function getDailyReportReviews(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as DailyReportIdParams;
  const reviews = await getDailyReportReviewsService(req.user!, id);
  sendSuccess(res, reviews);
}
