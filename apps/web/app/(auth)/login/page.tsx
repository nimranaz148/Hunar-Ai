"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AuthService,
  ApiError,
  DemoLoginRequest,
  FeatureFlagsService,
  apiErrorDetail,
  safeNextPath,
  type TokenResponse,
} from "@/lib/api";
import { loginSchema } from "@/lib/schemas/auth";
import { FormField, Input } from "@/components/ui/FormField";
import { AuthShell } from "@/components/layout/AuthShell";
import { ArrowRight, CheckCircle2, GraduationCap, Loader2, Lock, Store } from "lucide-react";

type DemoRole = "entrepreneur" | "mentor";

/** Keep the signed-in session in browser storage and the access-token cookie. */
function persistSession(response: TokenResponse): void {
  if (typeof window === "undefined") return;
  localStorage.setItem("access_token", response.access_token);
  localStorage.setItem("user", JSON.stringify(response.user));
  document.cookie = `access_token=${response.access_token}; path=/; max-age=86400; SameSite=Lax`;
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const justRegistered = searchParams.get("registered") === "1";

  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isLocked, setIsLocked] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  // One-click demo sign-in, shown while the Super Admin keeps the demo_login flag on.
  const [demoEnabled, setDemoEnabled] = useState(false);
  const [demoLoading, setDemoLoading] = useState<DemoRole | null>(null);

  useEffect(() => {
    let ignore = false;
    FeatureFlagsService.getRuntimeFeatureFlagsApiV1FeatureFlagsGet()
      .then((flags) => {
        if (!ignore) setDemoEnabled(flags.demo_login === true);
      })
      .catch(() => undefined);
    return () => {
      ignore = true;
    };
  }, []);

  // Same session handling for password and demo sign-in.
  const finishSignIn = (response: TokenResponse) => {
    persistSession(response);

    // Back to the page her session expired on, else role-based routing per PRD §14.2
    const role = response.user.role;
    const next = safeNextPath(searchParams.get("next"));
    if (response.user.force_password_change) {
      router.push("/change-password");
    } else if (next) {
      router.push(next);
    } else if (role === "super_admin") {
      router.push("/admin");
    } else if (role === "mentor") {
      router.push("/mentor");
    } else {
      router.push("/dashboard");
    }
  };

  const handleDemo = async (role: DemoRole) => {
    setServerError(null);
    setDemoLoading(role);
    try {
      const response = await AuthService.demoLoginRouteApiV1AuthDemoLoginPost({
        requestBody: {
          role: role === "mentor" ? DemoLoginRequest.role.MENTOR : DemoLoginRequest.role.ENTREPRENEUR,
        },
      });
      finishSignIn(response);
    } catch (err: unknown) {
      setServerError(apiErrorDetail(err, "The demo is not available right now."));
      setDemoLoading(null);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: "" }));
    }
    setServerError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setServerError(null);
    setIsLocked(false);

    // 1. Zod Validation
    const validation = loginSchema.safeParse(formData);
    if (!validation.success) {
      const fieldErrors: Record<string, string> = {};
      validation.error.issues.forEach((issue) => {
        const path = issue.path[0] as string;
        if (!fieldErrors[path]) {
          fieldErrors[path] = issue.message;
        }
      });
      setErrors(fieldErrors);
      return;
    }

    // 2. Submit to Login API
    setIsLoading(true);
    try {
      const response = await AuthService.loginApiV1AuthLoginPost({
        requestBody: {
          email: formData.email.trim(),
          password: formData.password,
        },
      });

      finishSignIn(response);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 423 || (err.body && String(err.body).includes("locked"))) {
          setIsLocked(true);
          setServerError(
            "Account locked due to 5 consecutive failed attempts. Please wait 15 minutes."
          );
        } else if (err.status === 401) {
          setServerError("Invalid email or password.");
        } else if (err.body && typeof err.body === "object" && "detail" in err.body) {
          setServerError(String((err.body as { detail: string }).detail));
        } else {
          setServerError("Unable to sign in. Please verify your credentials.");
        }
      } else {
        setServerError("Connection error. Please check if the server is running.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="w-full max-w-lg rounded-[var(--radius-lg)] border-2 border-[var(--color-ink)] bg-[var(--color-surface)] p-8 sm:p-10 animate-scale-in">
      <div className="mb-8">
        <h1 className="font-display text-6xl leading-none text-[var(--color-fg)]">Welcome back</h1>
        <p className="mt-2 text-sm text-[var(--color-fg-muted)]">
          Sign in to access your business plan, content & mentoring
        </p>
      </div>

      {justRegistered && (
        <div className="mb-5 p-3 rounded-[var(--radius-sm)] bg-[var(--color-success-subtle)] border border-[var(--color-success-border)] text-xs text-[var(--color-success)] flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          Account created successfully! Please sign in.
        </div>
      )}

      {serverError && (
        <div
          role="alert"
          className="mb-5 p-3 rounded-[var(--radius-sm)] bg-[var(--color-danger-subtle)] border border-[var(--color-danger-border)] text-xs text-[var(--color-danger)] font-medium flex items-center gap-2"
        >
          {isLocked && <Lock className="w-4 h-4 flex-shrink-0" />}
          {serverError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <FormField label="Email Address" name="email" required error={errors.email}>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="name@example.com"
            value={formData.email}
            onChange={handleChange}
            hasError={!!errors.email}
            disabled={isLoading}
          />
        </FormField>

        <FormField label="Password" name="password" required error={errors.password}>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={formData.password}
            onChange={handleChange}
            hasError={!!errors.password}
            disabled={isLoading}
          />
        </FormField>

        <button
          type="submit"
          disabled={isLoading}
          className="btn-primary w-full h-12 mt-2 flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed text-base"
        >
          {isLoading ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              Signing in...
            </>
          ) : (
            <>
              Sign In
              <ArrowRight className="w-5 h-5" />
            </>
          )}
        </button>
      </form>

      {demoEnabled && (
        <div className="mt-6" data-testid="demo-login">
          <div className="flex items-center gap-3 text-xs text-[var(--color-fg-muted)]">
            <span className="h-px flex-1 bg-[var(--color-border)]" />
            Just looking? Explore the demo
            <span className="h-px flex-1 bg-[var(--color-border)]" />
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {(
              [
                { role: "entrepreneur", label: "Try as Entrepreneur", Icon: Store },
                { role: "mentor", label: "Try as Mentor", Icon: GraduationCap },
              ] as const
            ).map(({ role, label, Icon }) => (
              <button
                key={role}
                type="button"
                onClick={() => void handleDemo(role)}
                disabled={isLoading || demoLoading !== null}
                className="h-11 rounded-[var(--radius-md)] border-2 border-[var(--color-ink)] bg-[var(--color-surface)] text-sm font-semibold text-[var(--color-fg)] hover:bg-[var(--color-surface-hover)] disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {demoLoading === role ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Icon className="w-4 h-4" />
                )}
                {label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-center text-2xs text-[var(--color-fg-subtle)]">
            Shared demo accounts with sample data. No password needed.
          </p>
        </div>
      )}

      <div className="mt-6 text-center space-y-2 text-xs text-[var(--color-fg-muted)]">
        <div>
          Don&apos;t have an account?{" "}
          <Link
            href="/signup"
            className="text-[var(--color-accent)] font-semibold hover:underline"
          >
            Create account
          </Link>
        </div>
        <div>
          Want to become a mentor?{" "}
          <Link
            href="/mentor-apply"
            className="text-[var(--color-accent)] font-semibold hover:underline"
          >
            Apply here
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <AuthShell>
      <Suspense
        fallback={
          <div className="w-full max-w-md rounded-[var(--radius-lg)] border-2 border-[var(--color-ink)] bg-[var(--color-surface)] p-8 text-center text-sm text-[var(--color-fg-muted)]">
            Loading sign in form...
          </div>
        }
      >
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
