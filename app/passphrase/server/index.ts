import { PasswordGenerator } from "@/app/passphrase/password-generator";
import {
  getActiveVersionId,
  readVersion,
} from "@/app/passphrase/word-list-versions";

const wordListUrl = process.env.NEXT_PUBLIC_WORD_LIST_URL as string;

let current:
  | { versionId: string | null; generator: Promise<PasswordGenerator> }
  | undefined;

/** Generator for the active word list, kept in memory until it changes. */
export async function getPasswordGenerator() {
  const versionId = await getActiveVersionId();
  if (current?.versionId !== versionId) {
    const loading = {
      versionId,
      generator: loadText(versionId).then(PasswordGenerator.fromText),
    };
    current = loading;
    // Try again on the next request instead of keeping the failure
    loading.generator.catch(() => {
      if (current === loading) current = undefined;
    });
  }
  return current!.generator;
}

async function loadText(versionId: string | null) {
  if (versionId !== null) return (await readVersion(versionId)).text;
  const response = await fetch(wordListUrl, { cache: "no-cache" });
  return response.text();
}
