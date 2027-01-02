import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { getTranslations } from "next-intl/server"

import { buttonVariants } from "~/components/ui/button"
import { AuthCard } from "~/features/auth/components/auth-card"
import { ChangePasswordForm } from "~/features/auth/components/change-password-form"
import { SignOutButton } from "~/features/auth/components/sign-out-button"
import { platformChangePassword } from "~/features/platform/auth/actions"
import { getSession } from "~/lib/auth"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.changePassword")
  return { title: t("metaTitle"), robots: { index: false } }
}

/**
 * `/change-password` on the admin host: forced after the temporary password
 * a super admin handed over, or chosen from the account menu.
 */
export default async function AdminChangePasswordPage() {
  const session = await getSession()
  if (!session) redirect("/login?next=/change-password")

  const t = await getTranslations("auth.changePassword")
  const forced = session.mustChangePassword

  return (
    <AuthCard
      title={t("title")}
      description={t(forced ? "forcedDescription" : "description")}
    >
      <ChangePasswordForm
        forced={forced}
        account={session.user.email ?? session.user.phone}
        next={null}
        action={platformChangePassword}
      />
      {forced ? (
        <SignOutButton variant="ghost" />
      ) : (
        <a
          href="/"
          className={buttonVariants({ variant: "ghost", size: "lg" })}
        >
          {t("cancel")}
        </a>
      )}
    </AuthCard>
  )
}
