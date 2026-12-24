export const queryKeys = {
  auth: {
    me: ["auth", "me"] as const,
    session: ["auth", "session"] as const,
  },
  employees: {
    all: ["employees"] as const,
    list: (params: object) => ["employees", "list", params] as const,
    detail: (id: string) => ["employees", "detail", id] as const,
  },
  departments: {
    all: ["departments"] as const,
    list: (params: object) => ["departments", "list", params] as const,
    detail: (id: string) => ["departments", "detail", id] as const,
  },
  tasks: {
    all: ["tasks"] as const,
    list: (params: object) => ["tasks", "list", params] as const,
    detail: (id: string) => ["tasks", "detail", id] as const,
    history: (id: string) => ["tasks", "history", id] as const,
    timeEntries: (assignmentId: string, page: number, limit: number) =>
      ["tasks", "time-entries", assignmentId, page, limit] as const,
    adjustments: (entryId: string) => ["tasks", "adjustments", entryId] as const,
    reports: (assignmentId: string) => ["tasks", "reports", assignmentId] as const,
  },
  reports: {
    all: ["reports"] as const,
    list: (params: object) => ["reports", "list", params] as const,
    detail: (id: string) => ["reports", "detail", id] as const,
  },
  requests: {
    all: ["requests"] as const,
    list: (params: object) => ["requests", "list", params] as const,
  },
  notifications: {
    all: ["notifications"] as const,
    unread: ["notifications", "unread"] as const,
    list: (params: object) => ["notifications", "list", params] as const,
    detail: (id: string) => ["notifications", "detail", id] as const,
  },
  analytics: {
    all: ["analytics"] as const,
    overview: (params: object) => ["analytics", "overview", params] as const,
    tasks: (params: object) => ["analytics", "tasks", params] as const,
    employee: (id: string, params: object) =>
      ["analytics", "employee", id, params] as const,
    department: (id: string, params: object) =>
      ["analytics", "department", id, params] as const,
  },
  evaluations: {
    all: ["evaluations"] as const,
    list: (employeeId: string, params: object) =>
      ["evaluations", "list", employeeId, params] as const,
    detail: (id: string) => ["evaluations", "detail", id] as const,
  },
  search: {
    all: (query: string) => ["search", query] as const,
  },
} as const;
