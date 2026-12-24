import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  createEmployee,
  getEmployee,
  listEmployees,
  resendEmployeeInvitation,
  revokeEmployeeInvitation,
  sendEmployeePasswordReset,
  updateEmployee,
  type ListEmployeesParams,
} from "@/features/employees/api";
import { queryKeys } from "@/lib/api/keys";
import type {
  CreatedEmployeeRecord,
  EmployeeInvitationLink,
  EmployeePasswordResetLink,
  UserRecord,
  UserRole,
} from "@/lib/api/types";
import { errorMessage } from "@/lib/utils";

export interface EmployeeFormInput {
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  departmentId: string;
  isActive: boolean;
}

export function useEmployeesListQuery(
  params: ListEmployeesParams = {},
  options: {
    enabled?: boolean;
    staleTime?: number;
    queryKeyParams?: object;
  } = {},
) {
  return useQuery({
    queryKey: queryKeys.employees.list(options.queryKeyParams ?? params),
    queryFn: () => listEmployees(params),
    enabled: options.enabled,
    staleTime: options.staleTime,
  });
}

export function useEmployeeDetailQuery(
  id: string,
  options: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: queryKeys.employees.detail(id),
    queryFn: () => getEmployee(id),
    enabled: options.enabled ?? Boolean(id),
  });
}

export function useResendEmployeeInvitationMutation(options?: {
  onSent?: (result: EmployeeInvitationLink) => void;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (employeeId: string) => resendEmployeeInvitation(employeeId),
    onSuccess: (result) => {
      toast.success("Invitation resent");
      void queryClient.invalidateQueries({ queryKey: queryKeys.employees.all });
      options?.onSent?.(result);
    },
    onError: (error) => {
      toast.error(errorMessage(error, "Could not resend the invitation."));
    },
  });
}

export function useRevokeEmployeeInvitationMutation(options?: {
  onSuccess?: () => void;
  onError?: () => void;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (employeeId: string) => revokeEmployeeInvitation(employeeId),
    onSuccess: () => {
      toast.success("Invitation revoked");
      options?.onSuccess?.();
      void queryClient.invalidateQueries({ queryKey: queryKeys.employees.all });
    },
    onError: (error) => {
      toast.error(errorMessage(error, "Could not revoke the invitation."));
      options?.onError?.();
    },
  });
}

export function useSendEmployeePasswordResetMutation(options?: {
  onSent?: (result: EmployeePasswordResetLink) => void;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (employeeId: string) => sendEmployeePasswordReset(employeeId),
    onSuccess: (result) => {
      toast.success("Password reset link sent");
      void queryClient.invalidateQueries({ queryKey: queryKeys.employees.all });
      options?.onSent?.(result);
    },
    onError: (error) => {
      toast.error(errorMessage(error, "Could not send the password reset link."));
    },
  });
}

export function useCreateEmployeeMutation(options?: {
  onInvitationCreated?: (
    saved: CreatedEmployeeRecord & { activationUrl: string },
  ) => void;
  onCreated?: (saved: UserRecord) => void;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: EmployeeFormInput) => {
      const departmentId =
        values.role === "super_admin" ? null : values.departmentId || null;
      return createEmployee({
        firstName: values.firstName.trim(),
        lastName: values.lastName.trim(),
        email: values.email.trim().toLowerCase(),
        role: values.role,
        departmentId,
      });
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.employees.all });
      queryClient.setQueryData(queryKeys.employees.detail(saved.id), saved);
      const activationUrl = (saved as CreatedEmployeeRecord).activationUrl;
      if (activationUrl) {
        options?.onInvitationCreated?.(
          saved as CreatedEmployeeRecord & { activationUrl: string },
        );
        toast.success("Invitation sent");
        return;
      }
      toast.success("Employee created");
      options?.onCreated?.(saved);
    },
  });
}

export function useUpdateEmployeeMutation(
  id: string,
  options?: { onUpdated?: (saved: UserRecord) => void },
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: EmployeeFormInput) => {
      const departmentId =
        values.role === "super_admin" ? null : values.departmentId || null;
      const payload: Parameters<typeof updateEmployee>[1] = {
        firstName: values.firstName.trim(),
        lastName: values.lastName.trim(),
        email: values.email.trim().toLowerCase(),
        role: values.role,
        departmentId,
        isActive: values.isActive,
      };
      return updateEmployee(id, payload);
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.employees.all });
      queryClient.setQueryData(queryKeys.employees.detail(saved.id), saved);
      toast.success("Employee updated");
      options?.onUpdated?.(saved);
    },
  });
}
