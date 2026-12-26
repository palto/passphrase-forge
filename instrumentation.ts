import { registerOTel } from "@vercel/otel";

export async function register() {
  registerOTel({ serviceName: "passphrase-forge" });
  // Temporary check, removed before merge
  if (
    process.env.VERCEL_ENV === "preview" &&
    process.env.NEXT_RUNTIME === "nodejs"
  ) {
    const { isVersionStoreConfigured } =
      await import("@/app/passphrase/word-list-versions");
    const configured = isVersionStoreConfigured();
    let outcome = "not tried";
    if (configured) {
      try {
        const { list } = await import("@vercel/blob");
        const current = new URL(process.env.NEXT_PUBLIC_WORD_LIST_URL ?? "");
        const prefix = decodeURIComponent(current.pathname.slice(1));
        const { blobs } = await list({ prefix, limit: 1 });
        outcome = blobs.some(({ url }) => new URL(url).host === current.host)
          ? "same store as the current list"
          : "different store than the current list";
      } catch (error) {
        outcome = `failed: ${error instanceof Error ? error.name : "unknown"}`;
      }
    }
    console.log(`blob-check configured=${configured} read=${outcome}`);
  }
}
