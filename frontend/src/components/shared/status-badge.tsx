import { Badge, type BadgeProps } from "@/components/ui/badge";
import { roleLabel, titleCase } from "@/lib/utils";

type BadgeVariant = NonNullable<BadgeProps["variant"]>;

function variantFor(kind: string, value: string): BadgeVariant {
  if (kind === "priority") {
    switch (value) {
      case "critical":
        return "danger";
      case "high":
        return "warning";
      case "medium":
        return "info";
      default:
        return "neutral";
    }
  }
  if (kind === "role") {
    switch (value) {
      case "super_admin":
        return "primary";
      case "supervisor":
        return "info";
      default:
        return "neutral";
    }
  }
  if (kind === "attendance") {
    return value === "true" || value === "active" ? "success" : "neutral";
  }
  if (kind === "account") {
    if (value === "active") return "success";
    if (value === "pending_activation") return "warning";
    return "neutral";
  }
  if (kind === "reassignment" || kind === "adjustment") {
    switch (value) {
      case "pending":
        return "warning";
      case "approved":
        return "success";
      case "rejected":
        return "danger";
      default:
        return "neutral";
    }
  }
  switch (value) {
    case "active":
    case "approved":
    case "completed":
      return "success";
    case "in_progress":
    case "submitted":
      return "primary";
    case "pending":
    case "pending_review":
    case "paused":
    case "changes_requested":
      return "warning";
    case "rejected":
      return "danger";
    case "cancelled":
    case "withdrawn":
    case "draft":
    case "assigned":
    default:
      return "neutral";
  }
}

export function statusLabel(kind: string, value: string): string {
  if (kind === "role") return roleLabel(value);
  if (kind === "priority") return titleCase(value);
  if (kind === "daily_report" || kind === "report_status") {
    if (value === "submitted") return "Pending Review";
    if (value === "changes_requested") return "Changes Requested";
    return titleCase(value);
  }
  if (kind === "review") {
    if (value === "pending") return "Pending Review";
    if (value === "changes_requested") return "Changes Requested";
    return titleCase(value);
  }
  if (kind === "task_report") {
    if (value === "pending_review" || value === "pending") return "Pending Review";
    if (value === "changes_requested") return "Changes Requested";
    return titleCase(value);
  }
  if (kind === "assignment") {
    if (value === "in_progress") return "In Progress";
    return titleCase(value);
  }
  if (kind === "account") {
    if (value === "pending_activation") return "Pending activation";
    return titleCase(value);
  }
  return titleCase(value);
}

export function StatusBadge({
  kind,
  value,
  className,
}: {
  kind: "task" | "priority" | "assignment" | "daily_report" | "review" | "task_report" | "reassignment" | "adjustment" | "role" | "attendance" | "account" | "report_status";
  value: string | boolean;
  className?: string;
}) {
  const normalized = typeof value === "boolean" ? String(value) : value;
  const badgeKind = kind === "attendance" ? "attendance" : kind;
  return (
    <Badge variant={variantFor(badgeKind, normalized)} className={className} dot={kind !== "priority" && kind !== "role"}>
      {kind === "attendance" ? (value ? "Active" : "Inactive") : statusLabel(kind, normalized)}
    </Badge>
  );
}
