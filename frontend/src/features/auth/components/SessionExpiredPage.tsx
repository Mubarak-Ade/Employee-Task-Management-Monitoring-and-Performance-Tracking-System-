import { Link, useNavigate } from "react-router";
import { ArrowLeft, Clock, UserCheck } from "lucide-react";
import { AuthLayout } from "@/app/layouts/AuthLayout";
import { InfoCard } from "@/features/auth/components/InfoCard";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/stores/auth-store";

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
          For your security, your session ended because your credentials expired
          or were revoked. Any unsaved changes have not been stored.
        </p>
        <p>
          Sign in again to continue working. You may be returned to your default
          landing page.
        </p>
      </InfoCard>
    </AuthLayout>
  );
}
