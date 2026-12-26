import "server-only";
import {
  get as getBlob,
  list,
  put,
  type ListBlobResultBlob,
} from "@vercel/blob";
import { createClient, get } from "@vercel/global-config";
import { getVercelOidcToken } from "@vercel/oidc";

export type WordListVersion = {
  /** Blob pathname, which identifies the version. */
  readonly id: string;
  readonly name: string;
  readonly bytes: number;
  readonly uploadedAt: Date;
};

// Each environment has its own versions, so previews can't change production
const environment = process.env.VERCEL_ENV ?? "development";
const versionsPrefix = `word-lists/${environment}/versions/`;
const activeKey = `active-word-list-${environment}`;

// The word lists are public data, so they can share a public store
const access = "public";

/** All uploaded versions, newest first. */
export async function listVersions(): Promise<WordListVersion[]> {
  const blobs: ListBlobResultBlob[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: versionsPrefix, cursor });
    blobs.push(...page.blobs);
    cursor = page.cursor;
  } while (cursor);
  return (
    blobs
      // Pathnames start with a timestamp, so sorting them sorts by age
      .sort((a, b) => b.pathname.localeCompare(a.pathname))
      .map(({ pathname, size, uploadedAt }) => ({
        id: pathname,
        name: versionName(pathname),
        bytes: size,
        uploadedAt: new Date(uploadedAt),
      }))
  );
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
  const result = await getBlob(id, { access });
  if (!result?.stream) throw new Error(`Word list version not found: ${id}`);
  return {
    text: await new Response(result.stream).text(),
    url: result.blob.url,
    uploadedAt: new Date(result.blob.uploadedAt),
  };
}

/** Selects the version to generate from. Null selects the original list. */
export async function setActiveVersion(id: string | null) {
  // The Global Config SDK can only read
  const response = await fetch(
    `https://api.vercel.com/v1/global-config/${createClient(process.env.GLOBAL_CONFIG).connection.id}/items`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${await getAccessToken()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        items: [{ operation: "upsert", key: activeKey, value: id }],
      }),
    },
  );
  if (!response.ok) throw new Error(await response.text());
}

/**
 * Exchanges the deployment's own OIDC token for a short-lived access token.
 * An OIDC policy in the Vercel team decides which deployments get one:
 * https://vercel.com/docs/oidc/policies#exchange-a-token
 */
async function getAccessToken(): Promise<string> {
  const response = await fetch("https://api.vercel.com/login/oauth/token", {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:token-exchange",
      // Vercel CLI, the built-in app that the policy is for
      client_id: "cl_HYyOPBNtFMfHhaUn9L4QPfTZz6TP47bp",
      subject_token_type: "urn:ietf:params:oauth:token-type:id_token",
      requested_token_type: "urn:ietf:params:oauth:token-type:access_token",
      team_id_or_slug: "toni-paloniemis-projects",
      subject_token: await getVercelOidcToken(),
    }),
  });
  if (!response.ok) throw new Error(await response.text());
  return (await response.json()).access_token;
}

/**
 * The version to generate from. Null means the original list. A change takes up
 * to 10 seconds to reach all regions, unless `consistentRead` is set.
 */
export async function getActiveVersionId(options?: {
  consistentRead: boolean;
}): Promise<string | null> {
  if (!process.env.GLOBAL_CONFIG) return null;
  return (await get<string | null>(activeKey, options)) ?? null;
}

function assertVersionId(id: string) {
  if (!id.startsWith(versionsPrefix)) {
    throw new Error(`Not a word list version: ${id}`);
  }
}

export const versionName = (id: string) => id.slice(id.lastIndexOf("/") + 1);
