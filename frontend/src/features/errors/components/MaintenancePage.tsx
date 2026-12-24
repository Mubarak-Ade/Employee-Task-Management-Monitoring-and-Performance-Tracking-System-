import { RefreshCw, Wrench } from "lucide-react";
import { ErrorPage } from "@/features/errors/components/ErrorPage";
import { Button } from "@/components/ui/button";

export function MaintenancePage() {
  return (
    <ErrorPage
      icon={<Wrench className="size-7" aria-hidden="true" />}
      code="Service Notice"
      title="Scheduled maintenance in progress"
      description={
        <p>
          empts is temporarily unavailable while maintenance is performed. Access
          will be restored as soon as the update is complete.
        </p>
      }
      actions={
        <Button onClick={() => window.location.reload()}>
          <RefreshCw aria-hidden="true" />
          Check again
        </Button>
      }
    />
  );
}
