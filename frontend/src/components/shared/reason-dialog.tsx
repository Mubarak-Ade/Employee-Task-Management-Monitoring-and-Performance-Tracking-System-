import { useEffect, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/input";
import { FormField } from "@/components/shared/form-field";

interface ReasonValues {
  reason: string;
}

export interface ReasonDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  label?: string;
  placeholder?: string;
  submitLabel?: string;
  submitVariant?: "primary" | "danger" | "success";
  required?: boolean;
  loading?: boolean;
  initialValue?: string;
  onSubmit: (reason: string) => void | Promise<void>;
  extra?: ReactNode;
}

export function ReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  label = "Reason",
  placeholder = "Provide a clear reason…",
  submitLabel = "Submit",
  submitVariant = "primary",
  required = true,
  loading = false,
  initialValue = "",
  onSubmit,
  extra,
}: ReasonDialogProps) {
  const schema = z.object({
    reason: required
      ? z
          .string()
          .trim()
          .min(1, `${label} is required.`)
          .max(2000, `${label} must be 2000 characters or fewer.`)
      : z
          .string()
          .trim()
          .max(2000, `${label} must be 2000 characters or fewer.`),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ReasonValues>({
    resolver: zodResolver(schema),
    defaultValues: { reason: initialValue },
  });

  useEffect(() => {
    if (open) reset({ reason: initialValue });
  }, [open, initialValue, reset]);

  const submit = handleSubmit(async (values) => {
    await onSubmit(values.reason.trim());
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !loading && onOpenChange(next)}>
      <DialogContent>
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : null}
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            {extra}
            <FormField
              label={label}
              htmlFor="reason-dialog-input"
              error={errors.reason?.message}
              required={required}
            >
              <Textarea
                id="reason-dialog-input"
                placeholder={placeholder}
                rows={4}
                disabled={loading}
                aria-invalid={errors.reason ? true : undefined}
                {...register("reason")}
              />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              disabled={loading}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant={submitVariant} loading={loading}>
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
