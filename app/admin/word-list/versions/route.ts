import { withAuth } from "@workos-inc/authkit-nextjs";
import { saveVersion } from "@/app/passphrase/word-list-versions";

/**
 * Saves cleaned words as a new version. A route handler, because the list is
 * larger than the default 1 MB body limit of Server Actions.
 */
export async function POST(request: Request) {
  const { role } = await withAuth();
  if (role !== "admin") return new Response(null, { status: 404 });

  const { name, words } = await request.json();
  return Response.json({ id: await saveVersion(name, words) }, { status: 201 });
}
