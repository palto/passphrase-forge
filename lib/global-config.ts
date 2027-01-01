import "server-only";
import { createClient, get } from "@vercel/global-config";

/**
 * Reads a value from Vercel Global Config, if there is one. A change takes up
 * to 10 seconds to reach all regions, unless `consistentRead` is set.
 */
export async function getGlobalConfigValue<T>(
  key: string,
  options?: { consistentRead: boolean },
): Promise<T | undefined> {
  if (!process.env.GLOBAL_CONFIG) return undefined;
  return get<T>(key, options);
}

export async function setGlobalConfigValue(key: string, value: unknown) {
  // The Global Config SDK can only read
  const response = await fetch(
    `https://api.vercel.com/v1/global-config/${createClient(process.env.GLOBAL_CONFIG).connection.id}/items`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${process.env.VERCEL_ACCESS_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ items: [{ operation: "upsert", key, value }] }),
    },
  );
  if (!response.ok) throw new Error(await response.text());
}
