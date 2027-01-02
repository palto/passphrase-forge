"use server";

import { requireAdmin } from "@/app/admin/require-admin";
import type { LoginPasswordRules } from "@/app/passphrase/login-password-rules";
import {
  createLoginPasswords,
  readKotusWords,
  type LoginPassword,
} from "@/app/passphrase/login-passwords";

/** The gateway limits how many calls can be open, so agents write several. */
const PASSWORDS_PER_AGENT = 10;

export type Run = {
  readonly passwords: LoginPassword[];
  readonly seconds: number;
  /** Of all model calls together, in US dollars. */
  readonly cost: number;
};

export async function generateLoginPasswords(
  count: number,
  models: { writer: string; proofreader?: string },
  rules: LoginPasswordRules,
): Promise<Run> {
  await requireAdmin();

  const start = performance.now();
  const words = await readKotusWords();
  const batches = await Promise.all(
    Array.from({ length: Math.ceil(count / PASSWORDS_PER_AGENT) }, (_, i) =>
      createLoginPasswords(
        words,
        Math.min(PASSWORDS_PER_AGENT, count - i * PASSWORDS_PER_AGENT),
        models,
        rules,
      ),
    ),
  );
  return {
    passwords: batches.flatMap(({ passwords }) => passwords),
    seconds: (performance.now() - start) / 1000,
    cost: batches.reduce((sum, batch) => sum + batch.cost, 0),
  };
}
