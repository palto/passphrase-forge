export type ParsedFile = {
  readonly format: "kotus" | "plain";
  /** Non-empty words in file order, duplicates included. */
  readonly words: string[];
};

export type CleaningOptions = {
  readonly trimDashes: boolean;
  readonly removeDuplicates: boolean;
};

export type CleaningResult = {
  readonly words: string[];
  readonly trimmedCount: number;
  readonly duplicateCount: number;
};

const KOTUS_WORD_COLUMN = "Hakusana";

/** Throws a TypeError when the bytes are not UTF-8. Removes a leading BOM. */
export function decodeUtf8(bytes: ArrayBuffer): string {
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

export function parseWordFile(text: string): ParsedFile {
  const lines = text.split("\n");
  const isKotus = lines[0].split("\t")[0].trim() === KOTUS_WORD_COLUMN;
  const words = isKotus
    ? lines.slice(1).map((line) => line.split("\t")[0])
    : lines;
  return {
    format: isKotus ? "kotus" : "plain",
    words: words.map((word) => word.trim()).filter(Boolean),
  };
}

// \p{Pd} covers every dash. Kotus 2024 mostly uses U+2011, not "-".
const EDGE_DASHES = /^[\p{Pd}\s]+|[\p{Pd}\s]+$/gu;

export function cleanWords(
  words: string[],
  { trimDashes, removeDuplicates }: CleaningOptions,
): CleaningResult {
  const trimmed = trimDashes
    ? words.map((word) => word.replace(EDGE_DASHES, ""))
    : words;
  const nonEmpty = trimmed.filter(Boolean);
  const unique = [...new Set(nonEmpty)];
  return {
    words: removeDuplicates ? unique : nonEmpty,
    trimmedCount: trimmed.filter((word, index) => word !== words[index]).length,
    duplicateCount: nonEmpty.length - unique.length,
  };
}

export const hasSpace = (word: string) => /\s/.test(word);
export const hasInnerDash = (word: string) =>
  /[^\p{Pd}]\p{Pd}+[^\p{Pd}]/u.test(word);
