import { Link } from "react-router";
import { ShieldCheck, UserRound } from "lucide-react";
import { Avatar } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { AuthUser } from "@/lib/api/types";
import { fullName, initials, roleLabel } from "@/lib/utils";

export function AccountSummaryCard({ user }: { user: AuthUser | null }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Account</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <Avatar
            initials={initials(user?.firstName, user?.lastName)}
            size="lg"
          />
          <div className="min-w-0">
            <p className="truncate font-label text-label-lg text-foreground">
              {fullName(user, "Account")}
            </p>
            <p className="truncate font-body text-body-sm text-muted-foreground">
              {user?.email ?? "—"}
            </p>
          </div>
        </div>
        <dl className="flex flex-col gap-2.5 border-t border-border pt-4 font-body text-body-sm">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-muted-foreground">Role</dt>
            <dd className="text-foreground">{roleLabel(user?.role)}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-muted-foreground">Access</dt>
            <dd className="inline-flex items-center gap-1.5 text-foreground">
              <ShieldCheck className="size-4 text-success" aria-hidden="true" />
              Permission managed
            </dd>
          </div>
        </dl>
        <Button asChild variant="secondary" className="justify-between">
          <Link to="/profile">
            <span className="flex items-center gap-2">
              <UserRound aria-hidden="true" />
              View My Profile
            </span>
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
