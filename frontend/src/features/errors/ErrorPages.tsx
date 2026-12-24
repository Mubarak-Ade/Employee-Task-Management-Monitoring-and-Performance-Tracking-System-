import { Link, useNavigate } from "react-router";
import { ArrowLeft, FileQuestion, RefreshCw, ServerCrash, ShieldAlert, Wrench } from "lucide-react";
import { AuthLayout } from "@/app/layouts/AuthLayout";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

function ErrorPage({
  icon,
  code,
  title,
  description,
  actions,
}: {
  icon: React.ReactNode;
  code: string;
  title: string;
  description: React.ReactNode;
  actions: React.ReactNode;
}) {
  return (
    <AuthLayout>
      <Card className="flex flex-col gap-5 p-6 text-center sm:p-8">
        <div className="flex flex-col items-center gap-3">
          <span className="flex size-14 items-center justify-center rounded-md bg-danger-tint text-danger">
            {icon}
          </span>
          <span className="font-label text-label-md uppercase tracking-widest text-muted-foreground">{code}</span>
          <h1 className="font-headline text-headline-lg text-foreground">{title}</h1>
          <div className="flex flex-col gap-2 font-body text-body-sm text-secondary-foreground">{description}</div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-center">{actions}</div>
      </Card>
    </AuthLayout>
  );
}

export function ForbiddenPage() {
  const navigate = useNavigate();
  return (
    <ErrorPage
      icon={<ShieldAlert className="size-7" aria-hidden="true" />}
      code="403 · Access Denied"
      title="You don't have access to this page"
      description={
        <p>
          Your role does not include the permission required for this screen. If you believe you need
          access, contact your system administrator.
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

export function NotFoundPage() {
  return (
    <ErrorPage
      icon={<FileQuestion className="size-7" aria-hidden="true" />}
      code="404 · Not Found"
      title="We couldn't find that page"
      description={
        <p>The page may have been moved, removed, or the address may be incorrect. Check the link and try again.</p>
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

export function ServerErrorPage() {
  return (
    <ErrorPage
      icon={<ServerCrash className="size-7" aria-hidden="true" />}
      code="500 · Server Error"
      title="Something went wrong on our end"
      description={
        <p>
          The server could not complete your request. Your data is safe — wait a moment and try again. If
          the problem continues, contact your system administrator.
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

export function MaintenancePage() {
  return (
    <ErrorPage
      icon={<Wrench className="size-7" aria-hidden="true" />}
      code="Service Notice"
      title="Scheduled maintenance in progress"
      description={
        <p>
          empts is temporarily unavailable while maintenance is performed. Access will be restored as
          soon as the update is complete.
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
