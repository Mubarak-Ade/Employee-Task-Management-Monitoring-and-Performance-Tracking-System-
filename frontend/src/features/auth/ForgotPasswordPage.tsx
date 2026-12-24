import { useState } from "react";
import { Link } from "react-router";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { ArrowLeft, KeyRound, Mail, MailCheck } from "lucide-react";
import { AuthLayout } from "@/app/layouts/AuthLayout";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { useForgotPasswordMutation } from "@/features/auth/queries";
import { usePageTitle } from "@/hooks";
import { errorMessage } from "@/lib/utils";

const forgotSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email address is required.")
    .email("Please enter a valid work email address."),
});

type ForgotValues = z.infer<typeof forgotSchema>;

const GENERIC_MESSAGE =
  "If an account exists for that email, a message has been sent.";

export function ForgotPasswordPage() {
  usePageTitle("Forgot Password");
  const [success, setSuccess] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const mutation = useForgotPasswordMutation();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotValues>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: "" },
  });

  const onSubmit = handleSubmit((values) => {
    setServerError(null);
    mutation.mutate(values.email.trim().toLowerCase(), {
      onSuccess: () => {
        setSuccess(true);
      },
      onError: (error) => {
        setServerError(
          errorMessage(error, "We could not process your request. Please try again."),
        );
      },
    });
  });

  if (success) {
    return (
      <AuthLayout>
        <div className="flex flex-col gap-6 rounded-md border border-border bg-card p-6 shadow-sm sm:p-8">
          <div className="flex flex-col items-center gap-3 text-center">
            <span className="flex size-12 items-center justify-center rounded-md bg-primary-tint text-primary">
              <MailCheck className="size-6" aria-hidden="true" />
            </span>
            <h1 className="font-headline text-headline-lg text-foreground">Check your email</h1>
            <p className="font-body text-body-sm text-secondary-foreground">{GENERIC_MESSAGE}</p>
            <p className="font-body text-body-sm text-muted-foreground">
              If your account is pending activation, we sent a new activation link instead.
            </p>
          </div>
          <Button asChild className="w-full">
            <Link to="/login">
              <ArrowLeft aria-hidden="true" />
              Back to sign in
            </Link>
          </Button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <div className="flex flex-col gap-6 rounded-md border border-border bg-card p-6 shadow-sm sm:p-8">
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="flex size-12 items-center justify-center rounded-md bg-primary-tint text-primary">
            <KeyRound className="size-6" aria-hidden="true" />
          </span>
          <h1 className="font-headline text-headline-lg text-foreground">Forgot your password?</h1>
          <p className="font-body text-body-sm text-secondary-foreground">
            Enter your work email and we&apos;ll send you a link to reset your password.
          </p>
        </div>

        {serverError ? (
          <Alert variant="danger" title="Unable to send email" role="alert">
            {serverError}
          </Alert>
        ) : null}

        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4" aria-label="Forgot password form">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="forgot-email">Email address</Label>
            <div className="relative flex items-center">
              <Mail className="pointer-events-none absolute left-3 size-4 text-muted-foreground" aria-hidden="true" />
              <Input
                id="forgot-email"
                type="email"
                autoComplete="email"
                placeholder="name@company.com"
                className="pl-9"
                aria-invalid={errors.email ? true : undefined}
                aria-describedby={errors.email ? "forgot-email-error" : undefined}
                {...register("email")}
              />
            </div>
            {errors.email ? (
              <p id="forgot-email-error" className="font-body text-body-sm text-danger" role="alert">
                {errors.email.message}
              </p>
            ) : null}
          </div>

          <Button
            type="submit"
            className="mt-2 w-full"
            loading={mutation.isPending}
            disabled={mutation.isPending}
          >
            {mutation.isPending ? "Sending…" : "Send reset link"}
          </Button>
        </form>

        <div className="border-t border-border pt-4">
          <Button asChild variant="ghost" className="w-full">
            <Link to="/login">
              <ArrowLeft aria-hidden="true" />
              Back to sign in
            </Link>
          </Button>
        </div>
      </div>
    </AuthLayout>
  );
}
