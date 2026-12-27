"use server";

import { gateway } from "@ai-sdk/gateway";
import { requireAdmin } from "@/app/admin/require-admin";
import { aiEnhance } from "@/app/passphrase/ai/core";
import { defaultGeneratorSettings } from "@/app/passphrase/password-generator";
import { getPasswordGenerator } from "@/app/passphrase/server";

export type Sample = {
  readonly seed: string[];
  /** Umlauts are kept, as in the pre-generated file. */
  readonly passphrase: string;
};

/** Runs the prompt with the given AI Gateway model on random seed words. */
export async function generateSamples(
  modelId: string,
  count: number,
): Promise<Sample[]> {
  await requireAdmin();

  const generator = await getPasswordGenerator();
  const { separator } = defaultGeneratorSettings;
  return Promise.all(
    Array.from({ length: count }, async () => {
      const seed = await generator.generateParts(defaultGeneratorSettings);
      const { passphrase } = await aiEnhance(
        { parts: seed, separator },
        gateway(modelId),
      );
      return { seed, passphrase };
    }),
  );
}
