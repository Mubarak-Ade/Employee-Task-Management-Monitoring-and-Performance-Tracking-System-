import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DailyReportVersionContent } from "@/features/reports/components/DailyReportVersionContent";
import type { AssignmentOption } from "@/features/reports/helpers";
import type {
  DailyReportVersion,
} from "@/lib/api/types";
import { formatDateTime } from "@/lib/utils";

export function DailyReportContentCard({
  versions,
  selectedVersionId,
  onSelectVersion,
  assignmentById,
  assignmentsLoading,
  assignmentsError,
}: {
  versions: DailyReportVersion[];
  selectedVersionId: string | null;
  onSelectVersion: (value: string) => void;
  assignmentById: Map<string, AssignmentOption>;
  assignmentsLoading: boolean;
  assignmentsError: boolean;
}) {
  const selectedVersion =
    versions.find((version) => version.id === selectedVersionId) ??
    versions[versions.length - 1] ??
    null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Report Content</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {!selectedVersion ? (
          <p className="font-body text-body-sm text-muted-foreground">
            No versions have been recorded for this report yet.
          </p>
        ) : (
          <Tabs
            value={selectedVersion.id}
            onValueChange={onSelectVersion}
          >
            <TabsList
              aria-label="Report versions"
              className="max-w-full flex-wrap"
            >
              {versions.map((version) => (
                <TabsTrigger key={version.id} value={version.id}>
                  Version {version.version}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent
              value={selectedVersion.id}
              className="flex flex-col gap-5"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-headline text-headline-md text-foreground">
                    Version {selectedVersion.version}
                  </h3>
                  <StatusBadge
                    kind="review"
                    value={selectedVersion.reviewState}
                  />
                </div>
                <p className="font-body text-label-sm text-muted-foreground">
                  {selectedVersion.submittedAt
                    ? `Submitted ${formatDateTime(selectedVersion.submittedAt)}`
                    : `Draft created ${formatDateTime(selectedVersion.createdAt)} · Last saved ${formatDateTime(selectedVersion.updatedAt)}`}
                </p>
              </div>

              <DailyReportVersionContent
                version={selectedVersion}
                assignmentById={assignmentById}
                assignmentsLoading={assignmentsLoading}
                assignmentsError={assignmentsError}
              />
            </TabsContent>
          </Tabs>
        )}
      </CardContent>
    </Card>
  );
}
