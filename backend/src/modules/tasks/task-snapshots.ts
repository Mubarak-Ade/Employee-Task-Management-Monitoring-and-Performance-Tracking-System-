export function toIso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

export interface AssignmentSnapshotSource {
  id: string;
  taskId: string;
  employeeId: string;
  assignedBy: string;
  responsibilityTitle: string | null;
  responsibilityDescription: string | null;
  assignmentType: string;
  status: string;
  assignedAt: Date;
  startedAt: Date | null;
  completedAt: Date | null;
}

export function assignmentSnapshot(
  assignment: AssignmentSnapshotSource,
): Record<string, unknown> {
  return {
    id: assignment.id,
    taskId: assignment.taskId,
    employeeId: assignment.employeeId,
    assignedBy: assignment.assignedBy,
    responsibilityTitle: assignment.responsibilityTitle,
    responsibilityDescription: assignment.responsibilityDescription,
    assignmentType: assignment.assignmentType,
    status: assignment.status,
    assignedAt: toIso(assignment.assignedAt),
    startedAt: toIso(assignment.startedAt),
    completedAt: toIso(assignment.completedAt),
  };
}

export interface TaskSnapshotSource {
  id: string;
  title: string;
  description: string;
  createdBy: string;
  priority: string;
  status: string;
  responsibilityMode: string;
  originalDeadline: Date;
  currentDeadline: Date;
  startedAt: Date | null;
  completedAt: Date | null;
  cancelledAt: Date | null;
  cancellationReason: string | null;
  clientReference: string | null;
  shipmentReference: string | null;
  containerNumber: string | null;
  warehouseReference: string | null;
}

export function taskSnapshot(task: TaskSnapshotSource): Record<string, unknown> {
  return {
    id: task.id,
    title: task.title,
    description: task.description,
    createdBy: task.createdBy,
    priority: task.priority,
    status: task.status,
    responsibilityMode: task.responsibilityMode,
    originalDeadline: toIso(task.originalDeadline),
    currentDeadline: toIso(task.currentDeadline),
    startedAt: toIso(task.startedAt),
    completedAt: toIso(task.completedAt),
    cancelledAt: toIso(task.cancelledAt),
    cancellationReason: task.cancellationReason,
    clientReference: task.clientReference,
    shipmentReference: task.shipmentReference,
    containerNumber: task.containerNumber,
    warehouseReference: task.warehouseReference,
  };
}

export interface TaskReportSnapshotSource {
  id: string;
  assignmentId: string;
  submittedBy: string;
  version: number;
  workPerformed: string;
  challenges: string | null;
  accomplishments: string | null;
  remarks: string | null;
  submittedAt: Date;
}

export function taskReportSnapshot(
  report: TaskReportSnapshotSource,
): Record<string, unknown> {
  return {
    id: report.id,
    assignmentId: report.assignmentId,
    submittedBy: report.submittedBy,
    version: report.version,
    workPerformed: report.workPerformed,
    challenges: report.challenges,
    accomplishments: report.accomplishments,
    remarks: report.remarks,
    submittedAt: toIso(report.submittedAt),
  };
}
