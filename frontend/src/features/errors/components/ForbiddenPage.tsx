import { Link, useNavigate } from "react-router";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { ErrorPage } from "@/features/errors/components/ErrorPage";
import { Button } from "@/components/ui/button";

export function ForbiddenPage() {
  const navigate = useNavigate();
  return (
    <ErrorPage
      icon={<ShieldAlert className="size-7" aria-hidden="true" />}
      code="403 · Access Denied"
      title="You don't have access to this page"
      description={
        <p>
          Your role does not include the permission required for this screen. If
          you believe you need access, contact your system administrator.
        </p>
      }
      actions={
        <>
          <Button variant="secondary" onClick={() => navigate(-1)}>
            <ArrowLeft aria-hidden="true" />
            Go back
          </Button>
          <Button asChild>
            <Link to="/">Return to Dashboard</Link>
          </Button>
        </>
      }
    />
  );
}
