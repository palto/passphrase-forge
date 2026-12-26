import "server-only";
import { get, head, list, put, type ListBlobResultBlob } from "@vercel/blob";
import { cacheLife, cacheTag } from "next/cache";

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
const activePrefix = `${root}/active/`;

// The word lists are public data, so they can share a public store
const access = "public";

const isVersionStoreConfigured = () =>
  !!(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);

/** All uploaded versions, newest first. */
export async function listVersions(): Promise<WordListVersion[]> {
  return (await listNewestFirst(versionsPrefix)).map(
    ({ pathname, size, uploadedAt }) => ({
      id: pathname,
      name: versionName(pathname),
      bytes: size,
      uploadedAt: new Date(uploadedAt),
    }),
  );
}

/** Pathnames start with a timestamp, so sorting them sorts by age. */
async function listNewestFirst(prefix: string) {
  const blobs: ListBlobResultBlob[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix, cursor });
    blobs.push(...page.blobs);
    cursor = page.cursor;
  } while (cursor);
  return blobs.sort((a, b) => b.pathname.localeCompare(a.pathname));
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
    { access, contentType: "text/plain; charset=utf-8" },
  );
  return pathname;
}

export async function readVersion(
  id: string,
): Promise<{ text: string; url: string; uploadedAt: Date }> {
  assertVersionId(id);
  const result = await get(id, { access });
  if (!result?.stream) throw new Error(`Word list version not found: ${id}`);
  return {
    text: await new Response(result.stream).text(),
    url: result.blob.url,
    uploadedAt: new Date(result.blob.uploadedAt),
  };
}

/**
 * Selects the version to generate from. Null selects the original list.
 * Each choice is a new file, because an overwritten public blob can be served
 * from the CDN cache for up to a minute.
 */
export async function setActiveVersion(id: string | null, now = new Date()) {
  if (id !== null) {
    assertVersionId(id);
    await head(id); // Throws when the version doesn't exist
  }
  await put(
    `${activePrefix}${now.toISOString()}.json`,
    JSON.stringify({ id }),
    {
      access,
      contentType: "application/json",
    },
  );
}

// Remote, because the in-memory cache isn't shared between server instances and
// expiring the tag wouldn't reach the other instances
async function readActiveVersionId(): Promise<string | null> {
  "use cache: remote";
  cacheTag(ACTIVE_WORD_LIST_TAG);
  cacheLife("max");

  const [newest] = await listNewestFirst(activePrefix);
  if (!newest) return null;
  const result = await get(newest.pathname, { access });
  if (!result?.stream) {
    throw new Error(`Active word list not readable: ${newest.pathname}`);
  }
  const { id } = await new Response(result.stream).json();
  return id;
}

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
