"use client";

import { ArrowRight, BellRing, KeyRound, MapPin, SunMoon, TriangleAlert, UserRound } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { PageIntro } from "@/components/layout/page-intro";
import l from "@/features/leaf-test/leaf-intel.module.css";
import { AccountInformationCard } from "@/features/profile/components/account-information-card";
import { AppearanceCard } from "@/features/profile/components/appearance-card";
import { ChangePasswordForm } from "@/features/profile/components/change-password-form";
import { DeleteAccountSection } from "@/features/profile/components/delete-account-section";
import { EditProfileForm } from "@/features/profile/components/edit-profile-form";
import { PhoneAlertsCard } from "@/features/profile/components/phone-alerts-card";
import { ProfileHeader } from "@/features/profile/components/profile-header";
import { ProfilePanel } from "@/features/profile/components/profile-panel";
import { useChangePassword, useDeleteAccount, useUpdateUserProfile, useUserProfile } from "@/features/profile/hooks";
import p from "@/features/profile/profile-intel.module.css";
import type {
  ChangePasswordFormValues,
  DeleteAccountFormValues,
  EditProfileFormValues,
} from "@/features/profile/schemas";
import { useAuth } from "@/providers/auth-provider";

export default function ProfilePage() {
  const t = useTranslations("profile");
  const tPages = useTranslations("navigation.pages");
  const tFarms = useTranslations("farms");
  const { refreshUser } = useAuth();
  const { data: profile, isLoading, isError, refetch } = useUserProfile();
  const updateProfile = useUpdateUserProfile();
  const changePassword = useChangePassword();
  const deleteAccount = useDeleteAccount();

  const handleUpdateProfile = async (values: EditProfileFormValues, imageFile?: File) => {
    await updateProfile.mutateAsync({ fullName: values.fullName, profileImageFile: imageFile });
    await refreshUser();
  };

  const handleChangePassword = async (values: ChangePasswordFormValues) => {
    await changePassword.mutateAsync({
      currentPassword: values.currentPassword,
      newPassword: values.newPassword,
      confirmPassword: values.confirmPassword,
    });
  };

  const handleDeleteAccount = async (values: DeleteAccountFormValues) => {
    await deleteAccount.mutateAsync({ currentPassword: values.currentPassword });
    // The DELETE response already cleared the session cookies; a full
    // reload drops all in-memory auth and query state for the old account.
    window.location.href = "/login";
  };

  return (
    <div className={l.page} data-intel-page="">
      <PageIntro title={tPages("profile.title")} subtitle={tPages("profile.subtitle")} />
      {isLoading && <div className={l.skeleton} aria-hidden="true" />}

      {!isLoading && isError && (
        <div className={l.emptyState} role="alert">
          <h2>{t("page.loadErrorTitle")}</h2>
          <p>{t("loadError")}</p>
          <button type="button" className={l.btnGlass} onClick={() => refetch()}>
            {t("page.tryAgain")}
          </button>
        </div>
      )}

      {!isLoading && !isError && profile && (
        <div className={p.layout}>
          <aside className={p.side}>
            <ProfileHeader profile={profile} />
            <AccountInformationCard profile={profile} />
            <Link href="/farms" className={p.farmsLink}>
              <span className={p.farmsIcon} aria-hidden="true">
                <MapPin strokeWidth={1.75} />
              </span>
              <span className={p.farmsText}>
                <b>{tFarms("manageFarms")}</b>
                <span>{t("sections.manageFarmsDescription")}</span>
              </span>
              <ArrowRight strokeWidth={1.75} className="rtl:-scale-x-100" aria-hidden="true" />
            </Link>
          </aside>

          <div className={p.main}>
            <ProfilePanel icon={UserRound} title={t("sections.profileInformation")}>
              <EditProfileForm profile={profile} onSubmit={handleUpdateProfile} />
            </ProfilePanel>
            <ProfilePanel icon={SunMoon} title={t("appearance.title")}>
              <AppearanceCard />
            </ProfilePanel>
            <ProfilePanel icon={BellRing} title={t("pushAlerts.title")}>
              <PhoneAlertsCard />
            </ProfilePanel>
            <ProfilePanel icon={KeyRound} title={t("sections.changePassword")}>
              <ChangePasswordForm onSubmit={handleChangePassword} />
            </ProfilePanel>
            <ProfilePanel icon={TriangleAlert} title={t("sections.dangerZone")} danger>
              <DeleteAccountSection onConfirm={handleDeleteAccount} />
            </ProfilePanel>
          </div>
        </div>
      )}
    </div>
  );
}
