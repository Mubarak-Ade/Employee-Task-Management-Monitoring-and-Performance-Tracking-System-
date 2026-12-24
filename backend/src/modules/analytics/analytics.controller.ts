import type { Request, Response } from "express";
import { sendSuccess } from "../../shared/http/api-response.js";
import type {
  AnalyticsIdParams,
  AnalyticsPeriodQuery,
  DepartmentAnalyticsQuery,
} from "./analytics.schemas.js";
import * as analyticsService from "./analytics.service.js";

export async function getOverview(req: Request, res: Response): Promise<void> {
  const query = req.validatedQuery as AnalyticsPeriodQuery;
  const overview = await analyticsService.getOverview(req.user!, query);
  sendSuccess(res, overview);
}

export async function getTaskAnalytics(
  req: Request,
  res: Response,
): Promise<void> {
  const query = req.validatedQuery as AnalyticsPeriodQuery;
  const analytics = await analyticsService.getTaskAnalytics(req.user!, query);
  sendSuccess(res, analytics);
}

export async function getEmployeeAnalytics(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as AnalyticsIdParams;
  const query = req.validatedQuery as AnalyticsPeriodQuery;
  const analytics = await analyticsService.getEmployeeAnalytics(
    req.user!,
    id,
    query,
  );
  sendSuccess(res, analytics);
}

export async function getDepartmentAnalytics(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as AnalyticsIdParams;
  const query = req.validatedQuery as DepartmentAnalyticsQuery;
  const result = await analyticsService.getDepartmentAnalytics(
    req.user!,
    id,
    query,
  );

  sendSuccess(
    res,
    {
      department: result.department,
      period: result.period,
      metrics: result.metrics,
      employees: result.employees,
    },
    { meta: { pagination: result.pagination } },
  );
}
