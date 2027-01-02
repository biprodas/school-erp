import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { apiConfig } from "~/config/api-config"
import { BRAND } from "~/config/brand-config"
import { ConsoleHome } from "~/features/platform/shell/components/console-home"
import { getSession } from "~/lib/auth"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin")
  return { title: t("title", { brand: BRAND.name }), robots: { index: false } }
}

/** `/` on the admin host: where the console's pages start. */
export default async function AdminHomePage() {
  const t = await getTranslations("admin.home")
  const session = await getSession()
  const name = session?.user.name ?? session?.user.email ?? ""

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-2xl font-semibold tracking-tight">
          {t("title", { name })}
        </h1>
        <p className="text-muted-foreground">
          {t("body", { brand: BRAND.name })}
        </p>
      </header>
      <ConsoleHome apiOrigin={apiConfig.publicApiUrl} />
    </div>
  )
}
