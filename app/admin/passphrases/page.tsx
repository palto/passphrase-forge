import { gateway } from "@ai-sdk/gateway";
import { getTranslations } from "next-intl/server";
import { AdminNav } from "@/app/admin/admin-nav";
import { PromptTester } from "@/app/admin/passphrases/prompt-tester";
import { requireAdmin } from "@/app/admin/require-admin";
import { systemPrompt } from "@/app/passphrase/ai/core";

export default async function PassphrasesPage() {
  await requireAdmin();

  const t = await getTranslations("Admin.passphrases");
  const { models } = await gateway.getAvailableModels();
  const modelIds = models
    .filter(({ modelType }) => modelType === "language")
    .map(({ id }) => id)
    .sort();

  return (
    <main className="flex items-center flex-col pt-4 pb-4 space-y-4 mx-auto max-w-4xl px-4">
      <h1 className="text-2xl">{t("title")}</h1>
      <AdminNav current="passphrases" />
      <p className="w-full text-sm">{t("help")}</p>
      <PromptTester
        modelIds={modelIds}
        // Without the indentation of the source code
        livePrompt={systemPrompt.trim().replace(/^ +/gm, "")}
      />
    </main>
  );
}
