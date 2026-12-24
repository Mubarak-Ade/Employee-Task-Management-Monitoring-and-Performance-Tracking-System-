import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  createDepartment,
  fetchDepartmentById,
  listDepartments,
  updateDepartment,
  type ListDepartmentsParams,
} from "@/features/departments/api";
import { queryKeys } from "@/lib/api/keys";
import type { DepartmentRecord } from "@/lib/api/types";

export interface DepartmentFormInput {
  name: string;
  code: string;
  description: string;
  managerId: string;
  isActive: boolean;
}

export function useDepartmentListQuery(
  params: ListDepartmentsParams = {},
  options: {
    enabled?: boolean;
    staleTime?: number;
    queryKeyParams?: object;
  } = {},
) {
  return useQuery({
    queryKey: queryKeys.departments.list(options.queryKeyParams ?? params),
    queryFn: () => listDepartments(params),
    enabled: options.enabled,
    staleTime: options.staleTime,
  });
}

export function useDepartmentDetailQuery(
  id: string,
  options: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: queryKeys.departments.detail(id),
    queryFn: () => fetchDepartmentById(id),
    enabled: options.enabled ?? Boolean(id),
  });
}

function departmentBase(values: DepartmentFormInput) {
  return {
    name: values.name.trim(),
    code: values.code.trim().toUpperCase(),
    description: values.description.trim() ? values.description.trim() : null,
    isActive: values.isActive,
  };
}

export function useCreateDepartmentMutation(options?: {
  onCreated?: (saved: DepartmentRecord) => void;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: DepartmentFormInput) =>
      // The backend rejects manager assignment on creation; assign a manager via edit.
      createDepartment(departmentBase(values)),
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.departments.all });
      queryClient.setQueryData(queryKeys.departments.detail(saved.id), saved);
      toast.success("Department created");
      options?.onCreated?.(saved);
    },
  });
}

export function useUpdateDepartmentMutation(
  id: string,
  existingManagerId: string | null | undefined,
  options?: { onUpdated?: (saved: DepartmentRecord) => void },
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: DepartmentFormInput) => {
      const managerId = values.managerId || null;
      return updateDepartment(id, {
        ...departmentBase(values),
        ...(existingManagerId !== undefined && managerId !== existingManagerId
          ? { managerId }
          : {}),
      });
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.departments.all });
      queryClient.setQueryData(queryKeys.departments.detail(saved.id), saved);
      toast.success("Department updated");
      options?.onUpdated?.(saved);
    },
  });
}
