export type UserRole = "super_admin" | "supervisor" | "staff";
export type TaskPriority = "low" | "medium" | "high" | "critical";
export type TaskStatus = "active" | "completed" | "cancelled";
export type ResponsibilityMode = "shared" | "individual" | "mixed";
export type AssignmentType = "shared" | "individual";
export type AssignmentStatus =
  | "assigned"
  | "in_progress"
  | "paused"
  | "submitted"
  | "completed"
  | "cancelled";
export type ReassignmentStatus = "pending" | "approved" | "rejected" | "withdrawn";
export type TimeEntrySource = "timer" | "manual";
export type AdjustmentStatus = "pending" | "approved" | "rejected" | "withdrawn";
export type ReviewDecision = "approved" | "rejected" | "changes_requested";
export type DailyReportStatus = "draft" | "submitted" | "approved" | "rejected" | "changes_requested";

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResult<T> {
  items: T[];
  pagination: PaginationMeta;
}

export interface AuthUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  departmentId: string | null;
}

export interface AuthResponse {
  user: AuthUser;
  permissions: string[];
  accessToken: string;
  tokenType: "Bearer";
  expiresIn: number;
}

export interface MeResponse {
  user: AuthUser;
  permissions: string[];
}

export interface UserRecord extends AuthUser {
  isActive: boolean;
  hasPassword: boolean;
  invitationPending: boolean;
  invitationExpiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreatedEmployeeRecord extends UserRecord {
  activationUrl?: string;
}

export interface EmployeeInvitationLink {
  expiresAt: string;
  activationUrl: string;
}

export interface EmployeePasswordResetLink {
  expiresAt: string;
  resetUrl: string;
}

export interface AccountTokenInfo {
  firstName: string;
  lastName: string;
  email: string;
  expiresAt: string;
}

export interface DepartmentRecord {
  id: string;
  name: string;
  code: string;
  description: string | null;
  managerId: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TaskAssignmentEmployee {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

export interface TaskAssignment {
  id: string;
  taskId: string;
  employeeId: string;
  assignedBy: string;
  responsibilityTitle: string | null;
  responsibilityDescription: string | null;
  assignmentType: AssignmentType;
  status: AssignmentStatus;
  progressPercent: number;
  assignedAt: string;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  employee: TaskAssignmentEmployee;
}

export interface TaskRecord {
  id: string;
  title: string;
  description: string;
  createdBy: string;
  priority: TaskPriority;
  status: TaskStatus;
  responsibilityMode: ResponsibilityMode;
  originalDeadline: string;
  currentDeadline: string;
  startedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  clientReference: string | null;
  shipmentReference: string | null;
  containerNumber: string | null;
  warehouseReference: string | null;
  createdAt: string;
  updatedAt: string;
  assignments: TaskAssignment[];
}

export interface TaskHistoryActor {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

export interface TaskHistoryEntry {
  id: string;
  taskId: string;
  assignmentId: string | null;
  actorId: string;
  action: string;
  previousValues: Record<string, unknown> | null;
  newValues: Record<string, unknown> | null;
  reason: string | null;
  createdAt: string;
  actor: TaskHistoryActor;
}

export interface TimeEntry {
  id: string;
  assignmentId: string;
  employeeId: string;
  startedAt: string;
  endedAt: string | null;
  source: TimeEntrySource;
  createdAt: string;
  updatedAt: string;
  durationSeconds: number | null;
  elapsedSeconds: number | null;
}

export interface AssignmentTimeSummary {
  totalEntries: number;
  closedEntries: number;
  openEntries: number;
  totalClosedDurationSeconds: number;
  totalOpenElapsedSeconds: number;
  totalDurationSeconds: number;
}

export interface TimeEntryListResult {
  entries: TimeEntry[];
  summary: AssignmentTimeSummary;
  pagination: PaginationMeta;
}

export interface TimeAdjustment {
  id: string;
  timeEntryId: string;
  requestedBy: string;
  reviewedBy: string | null;
  previousStartedAt: string;
  previousEndedAt: string | null;
  newStartedAt: string;
  newEndedAt: string | null;
  reason: string;
  status: AdjustmentStatus;
  reviewedAt: string | null;
  decisionNote: string | null;
  createdAt: string;
}

export interface AttachmentMetadata {
  id: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  uploadedBy: string;
  createdAt: string;
}

export interface TaskReportReview {
  id: string;
  reviewerId: string;
  reviewer: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  };
  decision: ReviewDecision;
  feedback: string | null;
  reviewedAt: string;
}

export interface TaskReport {
  id: string;
  assignmentId: string;
  submittedBy: string;
  version: number;
  workPerformed: string;
  challenges: string | null;
  accomplishments: string | null;
  remarks: string | null;
  submittedAt: string;
  status: "pending_review" | ReviewDecision;
  reviewState: "pending" | ReviewDecision;
  reviews: TaskReportReview[];
  attachments: AttachmentMetadata[];
  assignment?: {
    id: string;
    status: AssignmentStatus;
    progressPercent: number;
    completedAt: string | null;
  };
  task?: {
    id: string;
    status: TaskStatus;
    completedAt: string | null;
  };
}

export interface DailyReportEmployee {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  departmentId: string | null;
}

export interface DailyReportEntry {
  id: string;
  assignmentId: string;
  activitySummary: string;
  createdAt: string;
}

export interface DailyReportReview {
  id: string;
  dailyReportVersionId: string;
  version: number;
  reviewerId: string;
  reviewer: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  };
  decision: ReviewDecision;
  feedback: string | null;
  reviewedAt: string;
}

export interface DailyReportVersion {
  id: string;
  version: number;
  accomplishments: string;
  challenges: string | null;
  outstandingActivities: string | null;
  remarks: string | null;
  submittedAt: string | null;
  createdAt: string;
  updatedAt: string;
  reviewState: "draft" | "pending" | ReviewDecision;
  entries: DailyReportEntry[];
  reviews: DailyReportReview[];
  attachments: AttachmentMetadata[];
}

export interface DailyReportDetail {
  id: string;
  employeeId: string;
  employee: DailyReportEmployee;
  reportDate: string;
  status: DailyReportStatus;
  createdAt: string;
  updatedAt: string;
  versions: DailyReportVersion[];
}

export interface DailyReportVersionSummary {
  id: string;
  version: number;
  accomplishments: string;
  challenges: string | null;
  outstandingActivities: string | null;
  remarks: string | null;
  submittedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DailyReportListItem {
  id: string;
  employeeId: string;
  employee: DailyReportEmployee;
  reportDate: string;
  status: DailyReportStatus;
  createdAt: string;
  updatedAt: string;
  latestVersion: DailyReportVersionSummary | null;
  latestReview: DailyReportReview | null;
}

export interface ReassignmentRequestView {
  id: string;
  assignmentId: string;
  requestedBy: string;
  reason: string;
  status: ReassignmentStatus;
  reviewedBy: string | null;
  reviewedAt: string | null;
  decisionNote: string | null;
  createdAt: string;
  assignment: {
    id: string;
    taskId: string;
    employeeId: string;
    status: AssignmentStatus;
    assignmentType: AssignmentType;
    responsibilityTitle: string | null;
    responsibilityDescription: string | null;
    task: {
      id: string;
      title: string;
      status: TaskStatus;
      createdBy: string;
    };
  };
}

export interface NotificationRecord {
  id: string;
  type: string;
  title: string;
  message: string;
  resourceType: string | null;
  resourceId: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationListResult {
  notifications: NotificationRecord[];
  unreadCount: number;
  pagination: PaginationMeta;
}

export interface PerformanceMetrics {
  tasksAssigned: number;
  tasksCompleted: number;
  tasksInProgress: number;
  completionRate: number | null;
  tasksOverdue: number;
  taskReportsSubmitted: number;
  reviews: {
    approved: number;
    rejected: number;
    changesRequested: number;
    total: number;
  };
  approvalRate: number | null;
  timeLoggedSeconds: number;
  averageCompletedDurationSeconds: number | null;
}

export type AnalyticsScopeType = "company" | "department" | "self";

export interface AnalyticsScope {
  type: AnalyticsScopeType;
  departmentId: string | null;
  employeeId: string | null;
}

export interface AnalyticsPeriod {
  from: string;
  to: string;
  timezone: string;
}

export interface AnalyticsOverview {
  scope: AnalyticsScope;
  period: AnalyticsPeriod;
  metrics: PerformanceMetrics;
}

export interface TaskPriorityMetrics {
  priority: TaskPriority;
  tasksAssigned: number;
  tasksCompleted: number;
  tasksInProgress: number;
  tasksOverdue: number;
  completionRate: number | null;
}

export type ActiveAssignmentStatus = Exclude<AssignmentStatus, "cancelled">;

export interface AssignmentStatusCount {
  status: ActiveAssignmentStatus;
  count: number;
}

export interface TaskAnalytics extends AnalyticsOverview {
  byPriority: TaskPriorityMetrics[];
  byAssignmentStatus: AssignmentStatusCount[];
}

export interface AnalyticsEmployeeSummary {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  departmentId: string | null;
  isActive: boolean;
}

export interface EmployeeAnalytics {
  employee: AnalyticsEmployeeSummary;
  department: { id: string; name: string; code: string } | null;
  period: AnalyticsPeriod;
  metrics: PerformanceMetrics;
}

export interface DepartmentAnalyticsDepartment {
  id: string;
  name: string;
  code: string;
  description: string | null;
  isActive: boolean;
}

export interface DepartmentEmployeeMetrics {
  employee: AnalyticsEmployeeSummary;
  metrics: PerformanceMetrics;
}

export interface DepartmentAnalytics {
  department: DepartmentAnalyticsDepartment;
  period: AnalyticsPeriod;
  metrics: PerformanceMetrics;
  employees: DepartmentEmployeeMetrics[];
  pagination: PaginationMeta;
}

export interface PerformanceEvaluationEvaluator {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
}

export interface PerformanceEvaluation {
  id: string;
  employeeId: string;
  evaluatorId: string;
  evaluator: PerformanceEvaluationEvaluator;
  periodStart: string;
  periodEnd: string;
  workQuality: number;
  reliability: number;
  communication: number;
  initiative: number;
  comments: string | null;
  ownerIntervention: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PerformanceEvaluationListResult {
  evaluations: PerformanceEvaluation[];
  pagination: PaginationMeta;
}

export interface PerformanceEvaluationInput {
  employeeId: string;
  periodStart: string;
  periodEnd: string;
  workQuality: number;
  reliability: number;
  communication: number;
  initiative: number;
  comments?: string | null;
}

export interface PerformanceEvaluationUpdateInput {
  periodStart?: string;
  periodEnd?: string;
  workQuality?: number;
  reliability?: number;
  communication?: number;
  initiative?: number;
  comments?: string | null;
}
