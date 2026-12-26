import { signOut, withAuth } from "@workos-inc/authkit-nextjs";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { deploymentUrl } from "@/lib/deployment-url";

export default async function AdminPage() {
  const { role } = await withAuth({ ensureSignedIn: true });
  if (role !== "admin") notFound();

  const t = await getTranslations("Admin");
  return (
    <main className="flex items-center flex-col pt-4 pb-4 space-y-4 mx-auto max-w-lg px-4">
      <h1 className="text-2xl">{t("title")}</h1>
      <p>{t("placeholder")}</p>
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
