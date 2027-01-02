import { getTranslations } from "next-intl/server";
import { AdminNav } from "@/app/admin/admin-nav";
import { PasswordTester } from "@/app/admin/login-passwords/password-tester";
import { getTestModels } from "@/app/admin/passphrases/models";
import { requireAdmin } from "@/app/admin/require-admin";
import {
  DEFAULT_PROOFREADER,
  DEFAULT_WRITER,
} from "@/app/passphrase/login-passwords";

export default async function LoginPasswordsPage() {
  await requireAdmin();

  const t = await getTranslations("Admin.loginPasswords");
  const models = await getTestModels();

  return (
    <main className="flex items-center flex-col pt-4 pb-4 space-y-4 mx-auto max-w-4xl px-4">
      <h1 className="text-2xl">{t("title")}</h1>
      <AdminNav current="loginPasswords" />
      <p className="w-full text-sm">{t("help")}</p>
      <PasswordTester
        modelIds={models.map(({ id }) => id)}
        defaultModels={{
          writer: DEFAULT_WRITER,
          proofreader: DEFAULT_PROOFREADER,
        }}
      />
    </main>
  );
}
