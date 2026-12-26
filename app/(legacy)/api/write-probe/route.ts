import {
  getActiveVersionId,
  setActiveVersion,
} from "@/app/passphrase/word-list-versions";

export const dynamic = "force-dynamic";

/** Temporary: saves a test choice, reads it back and restores the old one. */
export async function GET() {
  if (process.env.VERCEL_ENV !== "preview") {
    return new Response(null, { status: 404 });
  }
  const read = () => getActiveVersionId({ consistentRead: true });
  const before = await read();
  let during, error;
  try {
    await setActiveVersion("write-probe");
    during = await read();
  } catch (e) {
    error = String(e);
  } finally {
    if (!error) await setActiveVersion(before);
  }
  const hasToken = Boolean(process.env.VERCEL_ACCESS_TOKEN);
  return Response.json({
    hasToken,
    before,
    during,
    after: await read(),
    error,
  });
}
