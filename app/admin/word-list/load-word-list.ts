import "server-only";
import { readVersion, versionName } from "@/app/passphrase/word-list-versions";

export type WordListEntry = {
  readonly line: number;
  readonly word: string;
};

export type WordList = {
  readonly name: string;
  /** Public address. Uploaded versions don't have one. */
  readonly url?: string;
  readonly bytes: number;
  readonly lastModified?: Date;
  /** Every line of the file, including empty ones. */
  readonly entries: WordListEntry[];
};

/** Reads an uploaded version, or the original list when the id is null. */
export async function loadWordList(
  versionId: string | null,
): Promise<WordList> {
  if (versionId === null) return loadOriginal();
  const { text, uploadedAt } = await readVersion(versionId);
  return {
    name: versionName(versionId),
    lastModified: uploadedAt,
    ...parse(text),
  };
}

async function loadOriginal(): Promise<WordList> {
  const url = process.env.NEXT_PUBLIC_WORD_LIST_URL;
  if (!url) throw new Error("NEXT_PUBLIC_WORD_LIST_URL is not configured");

  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Word list request failed with status ${response.status}`);
  }

  const lastModified = response.headers.get("last-modified");
  return {
    name: url,
    url,
    lastModified: lastModified ? new Date(lastModified) : undefined,
    ...parse(await response.text()),
  };
}

function parse(text: string) {
  return {
    bytes: new TextEncoder().encode(text).byteLength,
    // Split the same way as PasswordGenerator.fromText
    entries: text
      .split("\n")
      .map((word, index) => ({ line: index + 1, word: word.trim() })),
  };
}
