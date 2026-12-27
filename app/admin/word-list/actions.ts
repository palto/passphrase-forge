"use server";

import { refresh } from "next/cache";
import { requireAdmin } from "@/app/admin/require-admin";
import { setActiveVersion } from "@/app/passphrase/word-list-versions";

export async function activateVersion(id: string | null) {
  await requireAdmin();
  await setActiveVersion(id);
  refresh();
}
