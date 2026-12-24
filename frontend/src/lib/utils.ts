import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import {
  format,
  formatDistanceToNowStrict,
  isValid,
  parseISO,
} from "date-fns";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function toDate(value: string | Date | null | undefined): Date | null {
  if (value === null || value === undefined || value === "") return null;
  const date = value instanceof Date ? value : parseISO(value);
  return isValid(date) ? date : null;
}

export function formatDate(
  value: string | Date | null | undefined,
  pattern = "MMM d, yyyy",
  fallback = "—",
): string {
  const date = toDate(value);
  return date ? format(date, pattern) : fallback;
}

export function formatDateTime(
  value: string | Date | null | undefined,
  pattern = "MMM d, yyyy · HH:mm",
  fallback = "—",
): string {
  return formatDate(value, pattern, fallback);
}

export function formatRelative(
  value: string | Date | null | undefined,
  fallback = "—",
): string {
  const date = toDate(value);
  if (!date) return fallback;
  return `${formatDistanceToNowStrict(date)} ago`;
}

export function formatDateAuto(
  value: string | Date | null | undefined,
  relative: boolean,
  fallback = "—",
): string {
  return relative ? formatRelative(value, fallback) : formatDateTime(value, "MMM d, yyyy · HH:mm", fallback);
}

/** Converts an ISO timestamp to a local `datetime-local` input value. */
export function toDateTimeLocalValue(
  value: string | Date | null | undefined,
): string {
  const date = toDate(value);
  if (!date) return "";
  return format(date, "yyyy-MM-dd'T'HH:mm");
}

/** Converts a local `datetime-local` input value to an ISO timestamp. */
export function fromDateTimeLocalValue(value: string): string {
  const date = new Date(value);
  return isValid(date) ? date.toISOString() : "";
}

/** Local calendar date in `YYYY-MM-DD` form. */
export function toDateInputValue(date: Date = new Date()): string {
  return format(date, "yyyy-MM-dd");
}

export function formatDuration(
  totalSeconds: number | null | undefined,
  fallback = "—",
): string {
  if (totalSeconds === null || totalSeconds === undefined || Number.isNaN(totalSeconds)) {
    return fallback;
  }
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;
  if (hours > 0) {
    return `${hours}h ${minutes.toString().padStart(2, "0")}m`;
  }
  if (minutes > 0) {
    return `${minutes}m ${remainingSeconds.toString().padStart(2, "0")}s`;
  }
  return `${remainingSeconds}s`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

export function initials(firstName?: string | null, lastName?: string | null): string {
  const first = firstName?.trim().charAt(0) ?? "";
  const last = lastName?.trim().charAt(0) ?? "";
  const value = `${first}${last}`.toUpperCase();
  return value || "?";
}

export function fullName(
  person: { firstName?: string | null; lastName?: string | null } | null | undefined,
  fallback = "Unknown user",
): string {
  if (!person) return fallback;
  const name = [person.firstName, person.lastName].filter(Boolean).join(" ").trim();
  return name || fallback;
}

export function titleCase(value: string | null | undefined): string {
  if (!value) return "—";
  return value
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export function roleLabel(role: string | null | undefined): string {
  switch (role) {
    case "super_admin":
      return "System Admin";
    case "supervisor":
      return "Supervisor";
    case "staff":
      return "Staff";
    default:
      return titleCase(role);
  }
}

export function truncate(value: string, max = 120): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1).trimEnd()}…`;
}

export function errorMessage(error: unknown, fallback = "Something went wrong. Please try again."): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string" && error) return error;
  return fallback;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand("copy");
    document.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
}

export function isOverdue(deadline: string | null | undefined, status?: string): boolean {
  if (status && status !== "active") return false;
  const date = toDate(deadline);
  return date !== null && date.getTime() < Date.now();
}
