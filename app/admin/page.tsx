import { signOut, withAuth } from "@workos-inc/authkit-nextjs";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { loadWordList } from "@/app/admin/word-list";
import { WordListView } from "@/app/admin/word-list-view";
import { Button } from "@/components/ui/button";
import { deploymentUrl } from "@/lib/deployment-url";

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { role } = await withAuth({ ensureSignedIn: true });
  if (role !== "admin") notFound();

  const t = await getTranslations("Admin");
  const { q, page } = await searchParams;
  const wordList = await loadWordList().catch((error: unknown) => {
    console.error("Failed to load word list", error);
    return undefined;
  });

  return (
    <main className="flex items-center flex-col pt-4 pb-4 space-y-4 mx-auto max-w-lg px-4">
      <h1 className="text-2xl">{t("title")}</h1>
      <section className="w-full space-y-4">
        <h2 className="text-xl">{t("wordList.title")}</h2>
        {wordList ? (
          <WordListView
            wordList={wordList}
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
