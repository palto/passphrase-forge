import { signOut } from "@workos-inc/authkit-nextjs";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { AdminNav } from "@/app/admin/admin-nav";
import { requireAdmin } from "@/app/admin/require-admin";
import { loadWordList } from "@/app/admin/word-list/load-word-list";
import { ORIGINAL, VersionList } from "@/app/admin/word-list/version-list";
import { WordListView } from "@/app/admin/word-list/word-list-view";
import {
  getActiveVersionId,
  listVersions,
} from "@/app/passphrase/word-list-versions";
import { Button } from "@/components/ui/button";
import { deploymentUrl } from "@/lib/deployment-url";

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();

  const t = await getTranslations("Admin");
  const { q, page, version } = await searchParams;
  const [versions, activeId] = await Promise.all([
    listVersions(),
    getActiveVersionId({ consistentRead: true }),
  ]);
  const shownId =
    version === ORIGINAL
      ? null
      : typeof version === "string"
        ? version
        : activeId;
  const wordList = await loadWordList(shownId);

  return (
    <main className="flex items-center flex-col pt-4 pb-4 space-y-4 mx-auto max-w-lg px-4">
      <h1 className="text-2xl">{t("title")}</h1>
      <AdminNav current="wordList" />
      <section className="w-full space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl">{t("wordList.title")}</h2>
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/word-list/upload">{t("upload.title")}</Link>
          </Button>
        </div>
        <VersionList
          versions={versions}
          activeId={activeId}
          shownId={shownId}
        />
        <WordListView
          wordList={wordList}
          version={typeof version === "string" ? version : undefined}
          query={typeof q === "string" ? q.trim() : ""}
          page={Number.parseInt(String(page), 10) || 1}
        />
      </section>
      <form
        action={async () => {
          "use server";
          await signOut({ returnTo: deploymentUrl });
        }}
      >
        <Button type="submit" variant="outline">
          {t("signOut")}
        </Button>
      </form>
    </main>
  );
}
