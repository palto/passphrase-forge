"use server";

import { gateway } from "@ai-sdk/gateway";
import { requireAdmin } from "@/app/admin/require-admin";
import { aiEnhance } from "@/app/passphrase/ai/core";
import { defaultGeneratorSettings } from "@/app/passphrase/password-generator";
import { getPasswordGenerator } from "@/app/passphrase/server";

export type Sample = {
  readonly seed: string[];
  /** Passphrases keep umlauts, as in the pre-generated file. */
  readonly live: string;
  readonly draft: string;
};

/** Runs the live prompt and the draft on the same random seed words. */
export async function comparePrompts(
  modelId: string,
  count: number,
  draftPrompt: string,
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
        aiEnhance(details, model),
        aiEnhance(details, model, draftPrompt),
      ]);
      return { seed, live: live.passphrase, draft: draft.passphrase };
    }),
  );
}
