import "server-only";
import { withAuth } from "@workos-inc/authkit-nextjs";
import { notFound } from "next/navigation";

/** Sends logged-out visitors to login and shows a 404 to non-admins. */
export async function requireAdmin() {
  const { role } = await withAuth({ ensureSignedIn: true });
  if (role !== "admin") notFound();
}
