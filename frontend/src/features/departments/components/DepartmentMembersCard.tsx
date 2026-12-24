import { DataTable } from "@/components/shared/data-table";
import { ErrorState } from "@/components/shared/page";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { createDepartmentMemberColumns } from "@/features/departments/columns";
import type { UserRecord } from "@/lib/api/types";
import { errorMessage } from "@/lib/utils";

export function DepartmentMembersCard({
  members,
  loading,
  error,
  onRetry,
}: {
  members: UserRecord[];
  loading: boolean;
  error: unknown;
  onRetry: () => void;
}) {
  const memberColumns = createDepartmentMemberColumns();
  return (
    <Card className="overflow-hidden lg:col-span-3">
      <CardHeader>
        <CardTitle>Department Members</CardTitle>
      </CardHeader>
      <div className="mt-4">
        {error ? (
          <div className="p-5">
            <ErrorState
              title="Unable to load members"
              message={errorMessage(error)}
              onRetry={onRetry}
            />
          </div>
        ) : (
          <DataTable
            columns={memberColumns}
            data={members}
            getRowId={(member) => member.id}
            loading={loading}
            caption="Department members"
            minWidthClass="min-w-[520px]"
            emptyTitle="No members in this department"
            emptyDescription="Employees assigned to this department will appear here."
          />
        )}
      </div>
    </Card>
  );
}
