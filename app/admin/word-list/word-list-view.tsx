import Form from "next/form";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import type { WordList } from "@/app/admin/word-list/load-word-list";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const PAGE_SIZE = 100;

type Props = {
  wordList: WordList;
  /** The `version` search parameter, kept when searching and paging. */
  version?: string;
  query: string;
  page: number;
};

export function WordListView({ wordList, version, query, page }: Props) {
  const t = useTranslations("Admin.wordList");
  const format = useFormatter();

  const words = wordList.entries.filter(({ word }) => word);
  const needle = query.toLowerCase();
  const matches = words.filter(({ word }) =>
    word.toLowerCase().includes(needle),
  );
  const pageCount = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const currentPage = Math.min(Math.max(1, page), pageCount);
  const visible = matches.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  const details = [
    [t("words"), format.number(words.length)],
    [t("emptyLines"), format.number(wordList.entries.length - words.length)],
    [t("size"), t("kilobytes", { size: wordList.bytes / 1000 })],
    [
      t("lastModified"),
      wordList.lastModified
        ? format.dateTime(wordList.lastModified, {
            dateStyle: "medium",
            timeStyle: "long",
          })
        : t("unknown"),
    ],
  ];

  return (
    <>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        {details.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
        <dt className="text-muted-foreground">{t("file")}</dt>
        <dd className="break-all">
          {wordList.url ? (
            <a href={wordList.url} className="underline underline-offset-4">
              {wordList.name}
            </a>
          ) : (
            wordList.name
          )}
        </dd>
      </dl>

      <Form action="/admin" className="flex gap-2">
        {version && <input type="hidden" name="version" value={version} />}
        <Input
          key={query}
          type="search"
          name="q"
          defaultValue={query}
          aria-label={t("search")}
          placeholder={t("search")}
        />
        <Button type="submit" variant="outline">
          {t("submitSearch")}
        </Button>
      </Form>

      <p className="text-sm text-muted-foreground">
        {t("matches", { count: matches.length })}
      </p>
      {visible.length > 0 && (
        <table className="w-full text-sm">
          <thead className="text-left text-muted-foreground">
            <tr>
              <th className="w-24 py-1 font-medium">{t("line")}</th>
              <th className="py-1 font-medium">{t("word")}</th>
            </tr>
          </thead>
          <tbody>
            {visible.map(({ line, word }) => (
              <tr key={line} className="border-t">
                <td className="py-1 text-muted-foreground tabular-nums">
                  {line}
                </td>
                <td className="py-1 break-all">{word}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <nav
        aria-label={t("pagination")}
        className="flex items-center justify-between text-sm"
      >
        <PageLink
          version={version}
          query={query}
          page={currentPage - 1}
          enabled={currentPage > 1}
        >
          {t("previous")}
        </PageLink>
        <span>{t("page", { page: currentPage, pageCount })}</span>
        <PageLink
          version={version}
          query={query}
          page={currentPage + 1}
          enabled={currentPage < pageCount}
        >
          {t("next")}
        </PageLink>
      </nav>
    </>
  );
}

function PageLink({
  version,
  query,
  page,
  enabled,
  children,
}: {
  version?: string;
  query: string;
  page: number;
  enabled: boolean;
  children: React.ReactNode;
}) {
  if (!enabled) {
    return (
      <Button variant="outline" size="sm" disabled>
        {children}
      </Button>
    );
  }
  return (
    <Button asChild variant="outline" size="sm">
      <Link
        href={{
          pathname: "/admin",
          query: {
            ...(version && { version }),
            ...(query && { q: query }),
            page,
          },
        }}
        prefetch={false}
      >
        {children}
      </Link>
    </Button>
  );
}
