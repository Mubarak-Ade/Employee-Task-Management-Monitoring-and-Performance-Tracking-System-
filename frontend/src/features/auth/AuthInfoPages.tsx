import { Link, useNavigate } from "react-router";
import { ArrowLeft, Clock, UserCheck } from "lucide-react";
import { AuthLayout } from "@/app/layouts/AuthLayout";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAuthStore } from "@/stores/auth-store";

interface InfoCardProps {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
  primaryAction: React.ReactNode;
  secondaryAction?: React.ReactNode;
}

function InfoCard({ icon, title, children, primaryAction, secondaryAction }: InfoCardProps) {
  return (
    <Card className="flex flex-col gap-5 p-6 sm:p-8">
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="flex size-12 items-center justify-center rounded-md bg-primary-tint text-primary">
          {icon}
        </span>
        <h1 className="font-headline text-headline-lg text-foreground">{title}</h1>
        <div className="flex flex-col gap-2 font-body text-body-sm text-secondary-foreground">{children}</div>
      </div>
      <div className="flex flex-col gap-2">
        {primaryAction}
        {secondaryAction}
      </div>
    </Card>
  );
}

export function SessionExpiredPage() {
  const navigate = useNavigate();
  const acknowledgeExpiry = useAuthStore((state) => state.acknowledgeExpiry);

  return (
    <AuthLayout>
      <InfoCard
        icon={<Clock className="size-6" aria-hidden="true" />}
        title="Your session has expired"
        primaryAction={
          <Button
            className="w-full"
            onClick={() => {
              acknowledgeExpiry();
              navigate("/login", { replace: true });
            }}
          >
            <UserCheck aria-hidden="true" />
            Sign in again
          </Button>
        }
        secondaryAction={
          <Button asChild variant="ghost" className="w-full">
            <Link to="/login">
              <ArrowLeft aria-hidden="true" />
              Return to sign in
            </Link>
          </Button>
        }
      >
        <p>
          For your security, your session ended because your credentials expired or were revoked. Any
          unsaved changes have not been stored.
        </p>
        <p>Sign in again to continue working. You may be returned to your default landing page.</p>
      </InfoCard>
    </AuthLayout>
  );
}
