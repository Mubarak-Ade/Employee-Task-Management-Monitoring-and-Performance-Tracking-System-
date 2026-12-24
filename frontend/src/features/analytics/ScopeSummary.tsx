import { ShieldCheck } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import type { AnalyticsScope } from "@/lib/api/types";
import { scopeDescription, scopeTitle } from "./helpers";

export function ScopeSummary({ scope }: { scope: AnalyticsScope }) {
  return (
    <Alert variant="info" title={scopeTitle(scope)}>
      <span className="inline-flex items-start gap-2">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>{scopeDescription(scope)}</span>
      </span>
    </Alert>
  );
}
