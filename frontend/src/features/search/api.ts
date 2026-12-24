import { listDepartments } from "@/features/departments/api";
import { listEmployees } from "@/features/employees/api";
import { listTasks } from "@/features/tasks/api";
import type { DepartmentRecord, TaskRecord, UserRecord } from "@/lib/api/types";

export interface SearchModuleFlags {
  employees: boolean;
  tasks: boolean;
  departments: boolean;
}

export interface GlobalSearchResults {
  query: string;
  employees: { items: UserRecord[]; total: number };
  tasks: { items: TaskRecord[]; total: number };
  departments: { items: DepartmentRecord[]; total: number };
}

const SEARCH_PAGE_LIMIT = 5;

/**
 * Global search aggregates only modules with server-side `search` support:
 * /users, /tasks and /departments. Other modules are intentionally excluded.
 * A forbidden module is reported as an empty group rather than breaking the
 * whole search for a user with partial permissions.
 */
export async function runGlobalSearch(
  rawQuery: string,
  flags: SearchModuleFlags,
): Promise<GlobalSearchResults> {
  const query = rawQuery.trim();
  const empty = { items: [], total: 0 };

  if (!query) {
    return {
      query,
      employees: empty,
      tasks: empty,
      departments: empty,
    };
  }

  const [employees, tasks, departments] = await Promise.all([
    flags.employees
      ? listEmployees({ search: query, page: 1, limit: SEARCH_PAGE_LIMIT })
      : Promise.resolve(null),
    flags.tasks
      ? listTasks({ search: query, page: 1, limit: SEARCH_PAGE_LIMIT })
      : Promise.resolve(null),
    flags.departments
      ? listDepartments({ search: query, page: 1, limit: SEARCH_PAGE_LIMIT })
      : Promise.resolve(null),
  ]);

  return {
    query,
    employees: employees
      ? { items: employees.items, total: employees.pagination.total }
      : empty,
    tasks: tasks
      ? { items: tasks.items, total: tasks.pagination.total }
      : empty,
    departments: departments
      ? { items: departments.items, total: departments.pagination.total }
      : empty,
  };
}
