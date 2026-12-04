"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { PasswordInput } from "@/features/auth/components/password-input";
import { type LoginFormValues, loginSchema } from "@/features/auth/schemas";
import { useParseApiError } from "@/lib/i18n/use-api-error";
import { REDIRECT_PARAM } from "@/features/auth/lib/safe-redirect";
import { NotAdminError, useAuth } from "@/providers/auth-provider";

export function LoginForm() {
  const t = useTranslations("auth");
  const parseApiError = useParseApiError();
  const { login } = useAuth();
  const [formError, setFormError] = useState<string | null>(null);
  const [isRedirecting, setIsRedirecting] = useState(false);
  // "Sign in as admin": ticked when the page was opened for the admin side (?next=/admin).
  const [asAdmin, setAsAdmin] = useState(false);
  useEffect(() => {
    setAsAdmin(new URLSearchParams(window.location.search).get(REDIRECT_PARAM) === "/admin");
  }, []);

  /** Where to go after signing in follows the box: the Admin Dashboard, or the farmer home. */
  const chooseAdmin = (checked: boolean) => {
    setAsAdmin(checked);
    const url = new URL(window.location.href);
    if (checked) url.searchParams.set(REDIRECT_PARAM, "/admin");
    else if (url.searchParams.get(REDIRECT_PARAM) === "/admin") url.searchParams.delete(REDIRECT_PARAM);
    window.history.replaceState(null, "", url);
  };

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting: isSubmittingForm },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "", rememberMe: false },
  });

  const isSubmitting = isSubmittingForm || isRedirecting;

  const onSubmit = async (values: LoginFormValues) => {
    setFormError(null);
    try {
      await login(
        {
          email: values.email,
          password: values.password,
          rememberMe: values.rememberMe,
        },
        { asAdmin }
      );
      // (auth)/layout.tsx redirects to the validated ?next= destination.
      setIsRedirecting(true);
    } catch (error) {
      setFormError(error instanceof NotAdminError ? t("login.notAdmin") : parseApiError(error).message);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
      {formError && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      )}

      <div className="auth-field">
        <Label htmlFor="email">{t("fields.email")}</Label>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          placeholder={t("fields.emailPlaceholder")}
          aria-invalid={!!errors.email}
          className="h-11 rounded-[var(--radius-input)]"
          disabled={isSubmitting}
          {...register("email")}
        />
        <FieldError message={errors.email?.message} />
      </div>

      <div className="auth-field">
        <Label htmlFor="password">{t("fields.password")}</Label>
        <PasswordInput
          showIcon={false}
          id="password"
          autoComplete="current-password"
          placeholder={t("fields.passwordPlaceholder")}
          aria-invalid={!!errors.password}
          disabled={isSubmitting}
          {...register("password")}
        />
        <FieldError message={errors.password?.message} />
      </div>

      <div className="flex items-center justify-between">
        <Label htmlFor="rememberMe" className="font-normal">
          <Controller
            control={control}
            name="rememberMe"
            render={({ field }) => (
              <Checkbox
                id="rememberMe"
                disabled={isSubmitting}
                checked={field.value}
                onCheckedChange={field.onChange}
              />
            )}
          />
          {t("login.rememberMe")}
        </Label>
        <Link
          href="/forgot-password"
          className="text-sm font-medium text-primary hover:underline"
        >
          {t("login.forgotPassword")}
        </Link>
      </div>

      <Label htmlFor="asAdmin" className="auth-admin font-normal">
        <Checkbox
          id="asAdmin"
          disabled={isSubmitting}
          checked={asAdmin}
          onCheckedChange={(value) => chooseAdmin(value === true)}
        />
        <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
        {t("login.asAdmin")}
      </Label>

      <Button
        type="submit"
        disabled={isSubmitting}
        className="auth-submit"
      >
        {isSubmitting ? (
          <>
            <Spinner /> {t("login.submitting")}
          </>
        ) : (
          t("login.submit")
        )}
      </Button>

      <p className="text-center text-sm text-muted-foreground">
        {t.rich("login.noAccount", {
          link: (chunks) => (
            <Link href="/register" className="font-medium text-primary hover:underline">
              {chunks}
            </Link>
          ),
        })}
      </p>
    </form>
  );
}
