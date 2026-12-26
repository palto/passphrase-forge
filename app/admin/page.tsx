import { signOut } from "@workos-inc/authkit-nextjs";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { requireAdmin } from "@/app/admin/require-admin";
import { loadWordList } from "@/app/admin/word-list/load-word-list";
import { ORIGINAL, VersionList } from "@/app/admin/word-list/version-list";
import { WordListView } from "@/app/admin/word-list/word-list-view";
import {
  getActiveVersionId,
  isVersionStoreConfigured,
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
  const hasVersions = isVersionStoreConfigured();
  const [versions, activeId] = hasVersions
    ? await Promise.all([listVersions(), getActiveVersionId()])
    : [[], null];
  const shownId =
    version === ORIGINAL
      ? null
      : typeof version === "string"
        ? version
        : activeId;
  const wordList = await loadWordList(shownId).catch((error: unknown) => {
    console.error("Failed to load word list", error);
    return undefined;
  });

  return (
    <main className="flex items-center flex-col pt-4 pb-4 space-y-4 mx-auto max-w-lg px-4">
      <h1 className="text-2xl">{t("title")}</h1>
      <section className="w-full space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl">{t("wordList.title")}</h2>
          {hasVersions && (
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/word-list/upload">{t("upload.title")}</Link>
            </Button>
          )}
        </div>
        {hasVersions ? (
          <VersionList
            versions={versions}
            activeId={activeId}
            shownId={shownId}
          />
        ) : (
          <p className="text-sm text-muted-foreground">
            {t("versions.notConfigured")}
          </p>
        )}
        {wordList ? (
          <WordListView
            wordList={wordList}
            version={typeof version === "string" ? version : undefined}
            query={typeof q === "string" ? q.trim() : ""}
            page={Number.parseInt(String(page), 10) || 1}
          />
        ) : (
          <p role="alert">{t("wordList.loadError")}</p>
        )}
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
