import "server-only";
import { get, head, list, put } from "@vercel/blob";
import { unstable_cache } from "next/cache";

export type WordListVersion = {
  /** Blob pathname, which identifies the version. */
  readonly id: string;
  readonly name: string;
  readonly bytes: number;
  readonly uploadedAt: Date;
};

/** Expire this tag after changing the active version. */
export const ACTIVE_WORD_LIST_TAG = "active-word-list";

// Each environment has its own versions, so previews can't change production
const root = `word-lists/${process.env.VERCEL_ENV ?? "development"}`;
const versionsPrefix = `${root}/versions/`;
const activePathname = `${root}/active.json`;

export const isVersionStoreConfigured = () =>
  !!(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);

/** All uploaded versions, newest first. */
export async function listVersions(): Promise<WordListVersion[]> {
  const versions: WordListVersion[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: versionsPrefix, cursor });
    versions.push(
      ...page.blobs.map(({ pathname, size, uploadedAt }) => ({
        id: pathname,
        name: versionName(pathname),
        bytes: size,
        uploadedAt: new Date(uploadedAt),
      })),
    );
    cursor = page.cursor;
  } while (cursor);
  return versions.sort((a, b) => b.id.localeCompare(a.id));
}

/** Stores the words as a new version. It is not taken into use. */
export async function saveVersion(
  fileName: string,
  words: string[],
  now = new Date(),
): Promise<string> {
  const safeName = fileName
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}._ -]/gu, "_");
  const { pathname } = await put(
    `${versionsPrefix}${now.toISOString()}/${safeName}`,
    // No trailing line break: the generator would pick the empty line as a word
    words.join("\n"),
    { access: "private", contentType: "text/plain; charset=utf-8" },
  );
  return pathname;
}

export async function readVersion(
  id: string,
): Promise<{ text: string; uploadedAt: Date }> {
  assertVersionId(id);
  const result = await get(id, { access: "private" });
  if (!result?.stream) throw new Error(`Word list version not found: ${id}`);
  return {
    text: await new Response(result.stream).text(),
    uploadedAt: new Date(result.blob.uploadedAt),
  };
}

/** Selects the version to generate from. Null selects the original list. */
export async function setActiveVersion(id: string | null) {
  if (id !== null) {
    assertVersionId(id);
    await head(id); // Throws when the version doesn't exist
  }
  await put(activePathname, JSON.stringify({ id }), {
    access: "private",
    contentType: "application/json",
    allowOverwrite: true,
  });
}

const readActiveVersionId = unstable_cache(
  async (): Promise<string | null> => {
    const result = await get(activePathname, {
      access: "private",
      useCache: false,
    });
    if (!result?.stream) return null;
    const { id } = await new Response(result.stream).json();
    return id;
  },
  [activePathname],
  { tags: [ACTIVE_WORD_LIST_TAG] },
);

/** The version to generate from. Null means the original list. */
export async function getActiveVersionId(): Promise<string | null> {
  return isVersionStoreConfigured() ? readActiveVersionId() : null;
}

function assertVersionId(id: string) {
  if (!id.startsWith(versionsPrefix)) {
    throw new Error(`Not a word list version: ${id}`);
  }
}

export const versionName = (id: string) => id.slice(id.lastIndexOf("/") + 1);
