import { getTranslations } from "next-intl/server";
import { AdminNav } from "@/app/admin/admin-nav";
import { getTestModels } from "@/app/admin/passphrases/models";
import { PromptTester } from "@/app/admin/passphrases/prompt-tester";
import { requireAdmin } from "@/app/admin/require-admin";
import { getLiveSetup } from "@/app/passphrase/live-setup";

export default async function PassphrasesPage() {
  await requireAdmin();

  const t = await getTranslations("Admin.passphrases");
  const [models, liveSetup] = await Promise.all([
    getTestModels(),
    getLiveSetup({ consistentRead: true }),
  ]);

  return (
    <main className="flex items-center flex-col pt-4 pb-4 space-y-4 mx-auto max-w-4xl px-4">
      <h1 className="text-2xl">{t("title")}</h1>
      <AdminNav current="passphrases" />
      <p className="w-full text-sm">{t("help")}</p>
      <PromptTester models={models} liveSetup={liveSetup} />
    </main>
  );
}
