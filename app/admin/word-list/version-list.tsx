import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { activateVersion } from "@/app/admin/word-list/actions";
import type { WordListVersion } from "@/app/passphrase/word-list-versions";
import { Button } from "@/components/ui/button";

/** Value of the `version` search parameter for the original list. */
export const ORIGINAL = "original";

type Props = {
  versions: WordListVersion[];
  activeId: string | null;
  shownId: string | null;
};

export function VersionList({ versions, activeId, shownId }: Props) {
  const t = useTranslations("Admin.versions");
  const format = useFormatter();

  const rows = [
    ...versions.map(({ id, name, bytes, uploadedAt }) => ({
      id,
      name,
      details: t("details", {
        uploaded: format.dateTime(uploadedAt, {
          dateStyle: "medium",
          timeStyle: "long",
        }),
        size: bytes / 1000,
      }),
    })),
    { id: null, name: t("original"), details: t("originalDetails") },
  ];

  return (
    <ul className="divide-y border-y text-sm">
      {rows.map(({ id, name, details }) => (
        <li
          key={id ?? ORIGINAL}
          className="flex items-center justify-between gap-4 py-2"
        >
          <div className="min-w-0">
            <Link
              href={{ pathname: "/admin", query: { version: id ?? ORIGINAL } }}
              prefetch={false}
              aria-current={id === shownId ? "true" : undefined}
              className="break-all underline underline-offset-4 aria-[current]:font-semibold"
            >
              {name}
            </Link>
            <p className="text-muted-foreground">{details}</p>
          </div>
          {id === activeId ? (
            <span className="shrink-0 font-medium">{t("active")}</span>
          ) : (
            <form action={activateVersion.bind(null, id)} className="shrink-0">
              <Button type="submit" variant="outline" size="sm">
                {t("activate")}
              </Button>
            </form>
          )}
        </li>
      ))}
    </ul>
  );
}
