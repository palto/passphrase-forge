import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/app/admin/require-admin";
import { isVersionStoreConfigured } from "@/app/passphrase/word-list-versions";
import { UploadWizard } from "@/app/admin/word-list/upload/upload-wizard";

export default async function UploadWordListPage() {
  await requireAdmin();
  if (!isVersionStoreConfigured()) notFound();

  const t = await getTranslations("Admin.upload");
  return (
    <main className="flex flex-col pt-4 pb-4 space-y-4 mx-auto max-w-lg px-4">
      <Link
        href="/admin"
        className="text-sm underline underline-offset-4 self-start"
      >
        {t("back")}
      </Link>
      <h1 className="text-2xl">{t("title")}</h1>
      <UploadWizard />
    </main>
  );
}
