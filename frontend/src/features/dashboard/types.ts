import type { ReactNode } from "react";
import type {
  DailyReportListItem,
  ReassignmentRequestView,
} from "@/lib/api/types";

export type ApprovalTarget =
  | { kind: "daily_report"; report: DailyReportListItem }
  | { kind: "reassignment_request"; request: ReassignmentRequestView };

export interface ApprovalRow {
  key: string;
  timestamp: number;
  kind: "daily_report" | "reassignment_request";
  title: string;
  subtitle: string;
  avatarInitials: string | null;
  target: ApprovalTarget;
  reviewTo: string;
  approveLabel: string;
  reviewLabel: string;
}

export interface RecentActivityRow {
  key: string;
  to: string;
  timestamp: number;
  timeLabel: string;
  avatarInitials: string | null;
  content: ReactNode;
}
