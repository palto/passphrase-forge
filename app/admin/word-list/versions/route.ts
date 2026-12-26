import { withAuth } from "@workos-inc/authkit-nextjs";
import { z } from "zod";
import {
  isVersionStoreConfigured,
  saveVersion,
} from "@/app/passphrase/word-list-versions";

const uploadSchema = z.object({
  name: z.string().min(1).max(200),
  words: z.array(z.string().regex(/^\S(.*\S)?$/)).min(1),
});

/**
 * Saves cleaned words as a new version. A route handler, because the list is
 * larger than the default 1 MB body limit of Server Actions.
 */
export async function POST(request: Request) {
  const { role } = await withAuth();
  if (role !== "admin") return new Response(null, { status: 404 });
  if (!isVersionStoreConfigured()) return new Response(null, { status: 503 });

  const upload = uploadSchema.safeParse(
    await request.json().catch(() => undefined),
  );
  if (!upload.success) return new Response(null, { status: 400 });

  const id = await saveVersion(upload.data.name, upload.data.words);
  return Response.json({ id }, { status: 201 });
}
