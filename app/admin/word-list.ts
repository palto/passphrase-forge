import "server-only";

export type WordListEntry = {
  readonly line: number;
  readonly word: string;
};

export type WordList = {
  readonly url: string;
  readonly bytes: number;
  readonly lastModified?: Date;
  /** Every line of the file, including empty ones. */
  readonly entries: WordListEntry[];
};

/** Reads the current seed word list file, bypassing the generator's copy. */
export async function loadWordList(): Promise<WordList> {
  const url = process.env.NEXT_PUBLIC_WORD_LIST_URL;
  if (!url) throw new Error("NEXT_PUBLIC_WORD_LIST_URL is not configured");

  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Word list request failed with status ${response.status}`);
  }

  const text = await response.text();
  const lastModified = response.headers.get("last-modified");
  return {
    url,
    bytes: new TextEncoder().encode(text).byteLength,
    lastModified: lastModified ? new Date(lastModified) : undefined,
    // Split the same way as PasswordGenerator.fromText
    entries: text
      .split("\n")
      .map((word, index) => ({ line: index + 1, word: word.trim() })),
  };
}
