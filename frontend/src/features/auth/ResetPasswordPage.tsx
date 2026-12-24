import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Lock, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { AuthLayout } from "@/app/layouts/AuthLayout";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import {
  getPasswordResetInfo,
  resetPasswordRequest,
} from "@/features/auth/api";
import { usePageTitle } from "@/hooks";
import { errorMessage } from "@/lib/utils";

const resetSchema = z
  .object({
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(200, "Password must be 200 characters or fewer."),
    confirmPassword: z.string().min(1, "Please confirm your password."),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

type ResetValues = z.infer<typeof resetSchema>;

export function ResetPasswordPage() {
  usePageTitle("Reset Password");
  const location = useLocation();
  const navigate = useNavigate();
  const [token] = useState(
    () => new URLSearchParams(location.search).get("token")?.trim() ?? "",
  );
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    if (token && window.location.search.includes("token=")) {
      window.history.replaceState(window.history.state, "", window.location.pathname);
    }
  }, [token]);

  const infoQuery = useQuery({
    queryKey: ["auth", "password-reset", token],
    queryFn: () => getPasswordResetInfo(token),
    enabled: Boolean(token),
    retry: false,
  });

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  const mutation = useMutation({
    mutationFn: (password: string) =>
      resetPasswordRequest({ token, password }),
  });

  const onSubmit = handleSubmit((values) => {
    setServerError(null);
    mutation.mutate(values.password, {
      onError: (error) => {
        setServerError(
          errorMessage(error, "We could not reset your password. Please try again."),
        );
      },
    });
  });

  if (!token || infoQuery.isError) {
    const message = token
      ? errorMessage(
          infoQuery.error,
          "This password reset link is invalid or has expired.",
        )
      : "This password reset link is missing a valid token.";
    return (
      <AuthLayout>
        <div className="flex flex-col gap-5 rounded-md border border-border bg-card p-6 shadow-sm sm:p-8">
          <div className="flex flex-col items-center gap-3 text-center">
            <span className="flex size-12 items-center justify-center rounded-md bg-danger-tint text-danger">
              <Lock className="size-6" aria-hidden="true" />
            </span>
            <h1 className="font-headline text-headline-lg text-foreground">
              Reset link unavailable
            </h1>
            <p className="font-body text-body-sm text-secondary-foreground" role="alert">
              {message}
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <Button asChild className="w-full">
              <Link to="/forgot-password">Request a new reset link</Link>
            </Button>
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

  if (infoQuery.isLoading) {
    return (
      <AuthLayout>
        <div
          className="flex flex-col items-center gap-4 rounded-md border border-border bg-card p-8"
          role="status"
          aria-live="polite"
        >
          <span className="size-8 animate-spin rounded-full border-2 border-border border-t-primary" aria-hidden="true" />
          <p className="font-body text-body-sm text-muted-foreground">Validating reset link…</p>
        </div>
      </AuthLayout>
    );
  }

  if (mutation.isSuccess) {
    return (
      <AuthLayout>
        <div className="flex flex-col gap-6 rounded-md border border-border bg-card p-6 shadow-sm sm:p-8">
          <div className="flex flex-col items-center gap-3 text-center">
            <span className="flex size-12 items-center justify-center rounded-md bg-success-tint text-success">
              <CheckCircle2 className="size-6" aria-hidden="true" />
            </span>
            <h1 className="font-headline text-headline-lg text-foreground">Password updated</h1>
            <p className="font-body text-body-sm text-secondary-foreground">
              Your password has been changed and all active sessions have been signed out.
              Sign in with your new password to continue.
            </p>
          </div>
          <Button className="w-full" onClick={() => navigate("/login", { replace: true })}>
            Sign in with new password
          </Button>
        </div>
      </AuthLayout>
    );
  }

  const info = infoQuery.data;

  return (
    <AuthLayout>
      <div className="flex flex-col gap-6 rounded-md border border-border bg-card p-6 shadow-sm sm:p-8">
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="flex size-12 items-center justify-center rounded-md bg-primary-tint text-primary">
            <ShieldCheck className="size-6" aria-hidden="true" />
          </span>
          <h1 className="font-headline text-headline-lg text-foreground">Choose a new password</h1>
          {info ? (
            <p className="font-body text-body-sm text-secondary-foreground">
              Resetting password for <span className="font-medium text-foreground">{info.email}</span>
            </p>
          ) : null}
        </div>

        {serverError ? (
          <Alert variant="danger" title="Password reset failed" role="alert">
            {serverError}
          </Alert>
        ) : null}

        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4" aria-label="Reset password form">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="reset-password">New password</Label>
            <div className="relative flex items-center">
              <Lock className="pointer-events-none absolute left-3 size-4 text-muted-foreground" aria-hidden="true" />
              <Input
                id="reset-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="At least 8 characters"
                className="pl-9 pr-10"
                aria-invalid={errors.password ? true : undefined}
                aria-describedby={errors.password ? "reset-password-error" : undefined}
                {...register("password")}
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((current) => !current)}
                className="absolute right-2 inline-flex size-7 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {showPassword ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
              </button>
            </div>
            {errors.password ? (
              <p id="reset-password-error" className="font-body text-body-sm text-danger" role="alert">
                {errors.password.message}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="reset-confirm-password">Confirm password</Label>
            <Input
              id="reset-confirm-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Re-enter your new password"
              aria-invalid={errors.confirmPassword ? true : undefined}
              aria-describedby={errors.confirmPassword ? "reset-confirm-password-error" : undefined}
              {...register("confirmPassword")}
            />
            {errors.confirmPassword ? (
              <p id="reset-confirm-password-error" className="font-body text-body-sm text-danger" role="alert">
                {errors.confirmPassword.message}
              </p>
            ) : null}
          </div>

          <Button type="submit" className="mt-2 w-full" loading={mutation.isPending} disabled={mutation.isPending}>
            {mutation.isPending ? "Updating password…" : "Reset password"}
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
