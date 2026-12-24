import { Link, useLocation, useNavigate } from "react-router";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { CheckCircle2, Eye, EyeOff, Lock, Mail, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AuthLayout } from "@/app/layouts/AuthLayout";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { useLoginMutation } from "@/features/auth/queries";
import { useUIStore } from "@/stores/ui-store";
import { errorMessage } from "@/lib/utils";

const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email address is required")
    .email("Please enter a valid work email address."),
  password: z.string().min(1, "Password is required."),
});

type LoginValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const loginMutation = useLoginMutation();
  const defaultLandingPath = useUIStore((state) => state.defaultLandingPath);
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const fromState = (location.state as { from?: string } | null)?.from;
  const redirectTarget = fromState && fromState.startsWith("/") && !fromState.startsWith("/login") ? fromState : defaultLandingPath;

  const onSubmit = handleSubmit((values) => {
    setServerError(null);
    loginMutation.mutate(
      { email: values.email.trim().toLowerCase(), password: values.password },
      {
        onSuccess: () => {
          setSuccess(true);
          toast.success("Signed in successfully");
          navigate(redirectTarget, { replace: true });
        },
        onError: (error) => {
          setServerError(errorMessage(error, "Invalid email address or password. Please try again."));
        },
      },
    );
  });

  return (
    <AuthLayout>
      <Card className="flex flex-col gap-6 p-6 sm:p-8">
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="flex size-12 items-center justify-center rounded-md bg-primary-tint text-primary">
            <ShieldCheck className="size-6" aria-hidden="true" />
          </span>
          <h1 className="font-headline text-headline-lg text-foreground">Sign in to empts</h1>
          <p className="font-body text-body-sm text-secondary-foreground">
            Enter your organizational credentials to access your workspace.
          </p>
        </div>

        {serverError ? (
          <Alert variant="danger" title="Authentication failed" role="alert">
            {serverError}
          </Alert>
        ) : null}

        {success ? (
          <Alert variant="success" role="status">
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="size-4" aria-hidden="true" />
              Credentials verified. Redirecting to your workspace…
            </span>
          </Alert>
        ) : null}

        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4" aria-label="Sign in form">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="login-email">Email address</Label>
            <div className="relative flex items-center">
              <Mail className="pointer-events-none absolute left-3 size-4 text-muted-foreground" aria-hidden="true" />
              <Input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="name@company.com"
                className="pl-9"
                aria-invalid={errors.email ? true : undefined}
                aria-describedby={errors.email ? "login-email-error" : undefined}
                {...register("email")}
              />
            </div>
            {errors.email ? (
              <p id="login-email-error" className="font-body text-body-sm text-danger" role="alert">
                {errors.email.message}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="login-password">Password</Label>
              <Link
                to="/forgot-password"
                className="font-label text-label-sm text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative flex items-center">
              <Lock className="pointer-events-none absolute left-3 size-4 text-muted-foreground" aria-hidden="true" />
              <Input
                id="login-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter your password"
                className="pl-9 pr-10"
                aria-invalid={errors.password ? true : undefined}
                aria-describedby={errors.password ? "login-password-error" : undefined}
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
              <p id="login-password-error" className="font-body text-body-sm text-danger" role="alert">
                {errors.password.message}
              </p>
            ) : null}
          </div>

          <p className="font-body text-label-sm text-muted-foreground">
            New employee? Use the activation link sent to your work email. Sessions are protected
            by a secure, HttpOnly refresh cookie.
          </p>

          <Button
            type="submit"
            className="mt-2 w-full"
            loading={loginMutation.isPending}
            disabled={loginMutation.isPending || success}
          >
            {loginMutation.isPending ? "Signing in…" : "Sign In"}
          </Button>
        </form>

        <div className="flex items-center justify-between gap-2 border-t border-border pt-4">
          <span className="font-body text-body-sm text-muted-foreground">
            Protected by enterprise-grade session security
          </span>
        </div>
      </Card>
    </AuthLayout>
  );
}
