import { Link } from "react-router";
import { RefreshCw, ServerCrash } from "lucide-react";
import { ErrorPage } from "@/features/errors/components/ErrorPage";
import { Button } from "@/components/ui/button";

export function ServerErrorPage() {
  return (
    <ErrorPage
      icon={<ServerCrash className="size-7" aria-hidden="true" />}
      code="500 · Server Error"
      title="Something went wrong on our end"
      description={
        <p>
          The server could not complete your request. Your data is safe — wait a
          moment and try again. If the problem continues, contact your system
          administrator.
        </p>
      }
      actions={
        <>
          <Button variant="secondary" onClick={() => window.location.reload()}>
            <RefreshCw aria-hidden="true" />
            Reload page
          </Button>
          <Button asChild>
            <Link to="/">Return to Dashboard</Link>
          </Button>
        </>
      }
    />
  );
}
