"use server";

import { gateway } from "@ai-sdk/gateway";
import { requireAdmin } from "@/app/admin/require-admin";
import { aiEnhance, type ReasoningLevel } from "@/app/passphrase/ai/core";
import { defaultGeneratorSettings } from "@/app/passphrase/password-generator";
import { getPasswordGenerator } from "@/app/passphrase/server";

export type Result = {
  /** Keeps umlauts, as in the pre-generated file. */
  readonly passphrase: string;
  readonly seconds: number;
};

export type Sample = {
  readonly seed: string[];
  readonly live: Result;
  readonly draft: Result;
};

/** Runs the live prompt and the draft on the same random seed words. */
export async function comparePrompts(
  modelId: string,
  count: number,
  draftPrompt: string,
  reasoning: { live: ReasoningLevel; draft: ReasoningLevel },
): Promise<Sample[]> {
  await requireAdmin();

  const generator = await getPasswordGenerator();
  const model = gateway(modelId);
  const { separator } = defaultGeneratorSettings;
  return Promise.all(
    Array.from({ length: count }, async () => {
      const seed = await generator.generateParts(defaultGeneratorSettings);
      const details = { parts: seed, separator };
      const [live, draft] = await Promise.all([
        timed(() => aiEnhance(details, model, undefined, reasoning.live)),
        timed(() => aiEnhance(details, model, draftPrompt, reasoning.draft)),
      ]);
      return { seed, live, draft };
    }),
  );
}

async function timed(
  generate: () => Promise<{ passphrase: string }>,
): Promise<Result> {
  const start = performance.now();
  const { passphrase } = await generate();
  return { passphrase, seconds: (performance.now() - start) / 1000 };
}
