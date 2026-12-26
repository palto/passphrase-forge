const hosts: Record<string, string | undefined> = {
  production: process.env.VERCEL_PROJECT_PRODUCTION_URL,
  preview: process.env.VERCEL_BRANCH_URL,
};
const host = hosts[process.env.VERCEL_ENV ?? ""];

/** Public URL of the Vercel deployment. Undefined in local development. */
export const deploymentUrl = host ? `https://${host}` : undefined;
