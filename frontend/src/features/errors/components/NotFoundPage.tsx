import { Link } from "react-router";
import { FileQuestion } from "lucide-react";
import { ErrorPage } from "@/features/errors/components/ErrorPage";
import { Button } from "@/components/ui/button";

export function NotFoundPage() {
  return (
    <ErrorPage
      icon={<FileQuestion className="size-7" aria-hidden="true" />}
      code="404 · Not Found"
      title="We couldn't find that page"
      description={
        <p>
          The page may have been moved, removed, or the address may be incorrect.
          Check the link and try again.
        </p>
      }
      actions={
        <>
          <Button asChild variant="secondary">
            <Link to="/login">Sign in</Link>
          </Button>
          <Button asChild>
            <Link to="/">Return to Dashboard</Link>
          </Button>
        </>
      }
    />
  );
}
