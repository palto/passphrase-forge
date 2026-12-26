"use server";

import { updateTag } from "next/cache";
import { requireAdmin } from "@/app/admin/require-admin";
import {
  ACTIVE_WORD_LIST_TAG,
  setActiveVersion,
} from "@/app/passphrase/word-list-versions";

export async function activateVersion(id: string | null) {
  await requireAdmin();
  await setActiveVersion(id);
  updateTag(ACTIVE_WORD_LIST_TAG);
}
