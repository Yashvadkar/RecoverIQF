"use client";

import * as React from "react";
import { AlertCircle, Eye, EyeOff, ArrowRight } from "lucide-react";
import { z } from "zod";
import { signIn, type LoginState } from "./actions";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/input";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid work email address."),
  password: z.string().min(1, "Enter your password."),
});

interface LoginFormProps {
  initialError?: string;
}

export function LoginForm({ initialError }: LoginFormProps) {
  const [state, formAction, isPending] = React.useActionState<
    LoginState,
    FormData
  >(signIn, undefined);

  const [showPassword, setShowPassword] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<{
    email?: string;
    password?: string;
  }>({});

  const errorMessage = state?.error ?? initialError;

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    const formData = new FormData(event.currentTarget);
    const parsed = loginSchema.safeParse({
      email: formData.get("email"),
      password: formData.get("password"),
    });

    if (!parsed.success) {
      event.preventDefault();
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        email: flat.email?.[0],
        password: flat.password?.[0],
      });
      return;
    }

    setFieldErrors({});
  };

  return (
    <form
      action={formAction}
      onSubmit={handleSubmit}
      className="flex flex-col gap-4"
      noValidate
    >
      {errorMessage ? (
        <div
          role="alert"
          aria-live="polite"
          className="flex items-start gap-2.5 rounded-lg border border-danger/30 bg-danger-soft p-3 text-sm text-danger-ink"
        >
          <AlertCircle
            className="mt-0.5 size-4 shrink-0"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      <InputField
        name="email"
        type="email"
        label="Work email"
        placeholder="name@bank.com"
        autoComplete="email"
        required
        disabled={isPending}
        error={fieldErrors.email}
        onChange={() => {
          if (fieldErrors.email) {
            setFieldErrors((prev) => ({ ...prev, email: undefined }));
          }
        }}
      />

      <div className="relative">
        <InputField
          name="password"
          type={showPassword ? "text" : "password"}
          label="Password"
          placeholder="Enter your password"
          autoComplete="current-password"
          required
          disabled={isPending}
          error={fieldErrors.password}
          className="pr-12"
          onChange={() => {
            if (fieldErrors.password) {
              setFieldErrors((prev) => ({ ...prev, password: undefined }));
            }
          }}
        />
        <button
          type="button"
          onClick={() => setShowPassword((prev) => !prev)}
          aria-label={showPassword ? "Hide password" : "Show password"}
          disabled={isPending}
          className="absolute top-[28px] right-1 inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
        >
          {showPassword ? (
            <EyeOff className="size-4" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Eye className="size-4" strokeWidth={1.75} aria-hidden="true" />
          )}
        </button>
      </div>

      <Button
        type="submit"
        size="field"
        aria-busy={isPending}
        disabled={isPending}
        className="mt-2 w-full"
      >
        <ArrowRight className="size-5" strokeWidth={1.75} aria-hidden="true" />
        <span>{isPending ? "Signing in..." : "Sign in"}</span>
      </Button>
    </form>
  );
}
