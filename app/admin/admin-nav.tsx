import Link from "next/link";
import { useTranslations } from "next-intl";

const pages = {
  wordList: "/admin",
  passphrases: "/admin/passphrases",
  loginPasswords: "/admin/login-passwords",
} as const;

export function AdminNav({ current }: { current: keyof typeof pages }) {
  const t = useTranslations("Admin.nav");
  return (
    <nav aria-label={t("label")} className="flex gap-4 text-sm">
      {(["wordList", "passphrases", "loginPasswords"] as const).map((page) => (
        <Link
          key={page}
          href={pages[page]}
          aria-current={page === current ? "page" : undefined}
          className="underline underline-offset-4 aria-[current]:font-semibold"
        >
          {t(page)}
        </Link>
      ))}
    </nav>
  );
}
