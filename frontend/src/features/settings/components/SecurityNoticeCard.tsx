import { ShieldCheck } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

export function SecurityNoticeCard() {
  return (
    <Card>
      <CardContent className="flex items-start gap-3 p-5 font-body text-body-sm text-secondary-foreground">
        <ShieldCheck
          className="mt-0.5 size-4 shrink-0 text-primary"
          aria-hidden="true"
        />
        Your access token stays in memory and your session refresh token is held
        in a secure browser cookie. Preferences stored here contain no
        credentials.
      </CardContent>
    </Card>
  );
}
