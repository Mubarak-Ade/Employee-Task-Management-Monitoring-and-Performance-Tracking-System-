import { useEffect, useState } from "react";
import { Check, Copy, Link2 } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { copyToClipboard, formatDateTime } from "@/lib/utils";

export function AccountLinkDialog({
  open,
  onOpenChange,
  title,
  description,
  link,
  expiresAt,
  linkLabel,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  link: string;
  expiresAt: string | null;
  linkLabel: string;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) setCopied(false);
  }, [open, link]);

  const handleCopy = async () => {
    const copiedLink = await copyToClipboard(link);
    if (copiedLink) {
      setCopied(true);
      toast.success(`${linkLabel} copied`);
    } else {
      toast.error("Could not copy the link. Select and copy it manually.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="inline-flex items-center gap-2">
            <Link2 className="size-5 text-primary" aria-hidden="true" />
            {title}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="account-link-value">{linkLabel}</Label>
            <Input
              id="account-link-value"
              readOnly
              value={link}
              onFocus={(event) => event.currentTarget.select()}
              className="font-mono text-label-sm"
            />
          </div>
          {expiresAt ? (
            <p className="font-body text-body-sm text-muted-foreground">
              This link expires on{" "}
              <span className="font-medium text-foreground">{formatDateTime(expiresAt)}</span>. It
              can only be used once.
            </p>
          ) : null}
          <p className="font-body text-body-sm text-muted-foreground">
            The email has been queued. You can also copy this link and share it securely when email
            delivery is not configured. It will not be shown again.
          </p>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="secondary" onClick={() => void handleCopy()}>
            {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            {copied ? "Copied" : "Copy link"}
          </Button>
          <Button type="button" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
