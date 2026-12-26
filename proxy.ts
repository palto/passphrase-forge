import { authkitProxy } from "@workos-inc/authkit-nextjs";
import { deploymentUrl } from "@/lib/deployment-url";

export default authkitProxy({
  // Falls back to NEXT_PUBLIC_WORKOS_REDIRECT_URI in local development
  redirectUri: deploymentUrl && `${deploymentUrl}/callback`,
});

export const config = { matcher: ["/admin/:path*", "/sign-in"] };
