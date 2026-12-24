import type { Request, Response } from "express";
import {
  sendCreated,
  sendNoContent,
  sendSuccess,
} from "../../shared/http/api-response.js";
import type {
  CreateEvaluationBody,
  EvaluationIdParams,
  ListEvaluationsQuery,
  UpdateEvaluationBody,
} from "./performance-evaluations.schemas.js";
import * as evaluationsService from "./performance-evaluations.service.js";

export async function listEvaluations(
  req: Request,
  res: Response,
): Promise<void> {
  const query = req.validatedQuery as ListEvaluationsQuery;
  const result = await evaluationsService.listEvaluations(req.user!, query);
  sendSuccess(
    res,
    { evaluations: result.evaluations },
    { meta: { pagination: result.pagination } },
  );
}

export async function getEvaluation(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as EvaluationIdParams;
  const evaluation = await evaluationsService.getEvaluation(req.user!, id);
  sendSuccess(res, evaluation);
}

export async function createEvaluation(
  req: Request,
  res: Response,
): Promise<void> {
  const evaluation = await evaluationsService.createEvaluation(
    req.user!,
    req.body as CreateEvaluationBody,
  );
  sendCreated(res, evaluation);
}

export async function updateEvaluation(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as EvaluationIdParams;
  const evaluation = await evaluationsService.updateEvaluation(
    req.user!,
    id,
    req.body as UpdateEvaluationBody,
  );
  sendSuccess(res, evaluation);
}

export async function deleteEvaluation(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as EvaluationIdParams;
  await evaluationsService.deleteEvaluation(req.user!, id);
  sendNoContent(res);
}
