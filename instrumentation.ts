import { registerOTel } from "@vercel/otel";

export async function register() {
  registerOTel({ serviceName: "passphrase-forge" });
  // Temporary check, removed before merge
  if (
    process.env.VERCEL_ENV === "preview" &&
    process.env.NEXT_RUNTIME === "nodejs"
  ) {
    const store = await import("@/app/passphrase/word-list-versions");
    const { del, get, list } = await import("@vercel/blob");
    const created: string[] = [];
    const steps: string[] = [];
    try {
      const id = await store.saveVersion("claude test ä.txt", ["testi", "yö"]);
      created.push(id);
      steps.push("saved");
      const { text } = await store.readVersion(id);
      steps.push(text === "testi\nyö" ? "read back" : "READ DIFFERS");
      const listed = (await store.listVersions()).some((v) => v.id === id);
      steps.push(listed ? "listed" : "NOT LISTED");
      await store.setActiveVersion(id);
      const { blobs } = await list({ prefix: "word-lists/preview/active/" });
      for (const { pathname } of blobs) {
        const marker = await get(pathname, { access: "public" });
        const content = await new Response(marker?.stream).json();
        if (content.id === id) created.push(pathname);
      }
      steps.push(created.length === 2 ? "chosen" : "MARKER NOT FOUND");
    } catch (error) {
      steps.push(`FAILED ${error instanceof Error ? error.name : "unknown"}`);
    }
    // Only the files created above
    if (created.length) await del(created);
    const left = (await list({ prefix: "word-lists/" })).blobs.length;
    console.log(
      `blob-check ${steps.join(", ")}; removed ${created.length}, left ${left}`,
    );
  }
}
