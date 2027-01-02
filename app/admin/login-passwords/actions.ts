"use server";

import { requireAdmin } from "@/app/admin/require-admin";
import type { LoginPasswordRules } from "@/app/passphrase/login-password-rules";
import {
  createLoginPasswords,
  type LoginPassword,
  type Progress,
} from "@/app/passphrase/login-passwords";

export type Run = {
  readonly passwords: LoginPassword[];
  readonly seconds: number;
  /** Of all model calls together, in US dollars. */
  readonly cost: number;
};

export type RunEvent =
  | {
      readonly type: "progress";
      readonly agent: number;
      readonly progress: Progress;
    }
  | { readonly type: "done"; readonly run: Run };

/** Streams what the agents do, and the passwords as the last event. */
export async function generateLoginPasswords(
  count: number,
  models: { writer: string; proofreader?: string },
  rules: LoginPasswordRules,
): Promise<ReadableStream<RunEvent>> {
  await requireAdmin();

  return new ReadableStream<RunEvent>({
    async start(controller) {
      const start = performance.now();
      const { passwords, cost } = await createLoginPasswords(
        count,
        models,
        rules,
        (agent, progress) =>
          controller.enqueue({ type: "progress", agent, progress }),
      );
      const seconds = (performance.now() - start) / 1000;
      controller.enqueue({ type: "done", run: { passwords, seconds, cost } });
      controller.close();
    },
  });
}
