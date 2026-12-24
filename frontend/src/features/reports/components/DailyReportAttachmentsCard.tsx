import { AttachmentUploader } from "@/features/attachments/components";
import { Card, CardContent } from "@/components/ui/card";
import type { AttachmentMetadata } from "@/lib/api/types";

export function DailyReportAttachmentsCard({
  canUpload,
  attachments,
  onChange,
  pending,
}: {
  canUpload: boolean;
  attachments: AttachmentMetadata[];
  onChange: (attachments: AttachmentMetadata[]) => void;
  pending: boolean;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3 p-5 sm:p-6">
        <h2 className="font-headline text-headline-md text-foreground">
          Attachments
        </h2>
        {canUpload ? (
          <AttachmentUploader
            value={attachments}
            onChange={onChange}
            disabled={pending}
            label="Supporting attachments"
            hint="Optional documents or images supporting this daily report. New revisions start without previous attachments."
          />
        ) : (
          <p className="font-body text-body-sm text-muted-foreground">
            Your role cannot upload attachments.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
