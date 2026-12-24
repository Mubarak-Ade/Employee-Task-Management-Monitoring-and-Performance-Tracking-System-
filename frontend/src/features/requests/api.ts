import { apiList, apiRequest, type QueryParams } from "@/lib/api/client";
import type {
  PaginatedResult,
  ReassignmentRequestView,
  ReassignmentStatus,
} from "@/lib/api/types";

export interface ListReassignmentRequestsParams {
  page?: number;
  limit?: number;
  status?: ReassignmentStatus;
}

export function listReassignmentRequests(
  params: ListReassignmentRequestsParams = {},
): Promise<PaginatedResult<ReassignmentRequestView>> {
  return apiList<ReassignmentRequestView>(
    "/reassignment-requests",
    params as QueryParams,
  );
}

export function createReassignmentRequest(body: {
  assignmentId: string;
  reason: string;
}): Promise<ReassignmentRequestView> {
  return apiRequest<ReassignmentRequestView>("/reassignment-requests", {
    method: "POST",
    body,
  });
}

export function decideReassignmentRequest(
  id: string,
  body: { status: "approved" | "rejected" | "withdrawn"; decisionNote?: string },
): Promise<ReassignmentRequestView> {
  return apiRequest<ReassignmentRequestView>(`/reassignment-requests/${id}`, {
    method: "PATCH",
    body,
  });
}
