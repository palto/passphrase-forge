import { getVercelOidcToken } from "@vercel/oidc";
import {
  getActiveVersionId,
  setActiveVersion,
} from "@/app/passphrase/word-list-versions";

export const dynamic = "force-dynamic";

/** Temporary: saves the current choice again, to test the OIDC policy. */
export async function GET() {
  if (process.env.VERCEL_ENV !== "preview") {
    return new Response(null, { status: 404 });
  }
  const token = await getVercelOidcToken();
  const { iss, aud, sub } = JSON.parse(
    Buffer.from(token.split(".")[1], "base64url").toString(),
  );
  const hasStore = Boolean(process.env.GLOBAL_CONFIG);
  let write = "ok";
  try {
    await setActiveVersion(await getActiveVersionId({ consistentRead: true }));
  } catch (error) {
    write = String(error);
  }
  return Response.json({ iss, aud, sub, hasStore, write });
}
