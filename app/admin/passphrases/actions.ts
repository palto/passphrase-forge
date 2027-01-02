"use server";

import { gateway } from "@ai-sdk/gateway";
import { wrapLanguageModel } from "ai";
import { refresh } from "next/cache";
import { judge, type Verdict } from "@/app/admin/passphrases/judge";
import { requireAdmin } from "@/app/admin/require-admin";
import { aiEnhance, type ReasoningLevel } from "@/app/passphrase/ai/core";
import {
  getLiveSetup,
  saveLiveSetup,
  type LiveSetup,
} from "@/app/passphrase/live-setup";
import { defaultGeneratorSettings } from "@/app/passphrase/password-generator";
import type { PhraseBuilderInput } from "@/app/passphrase/phrase-builder";
import { getPasswordGenerator } from "@/app/passphrase/server";

export type Result = {
  /** Keeps umlauts, as in the pre-generated file. */
  readonly passphrase: string;
  readonly seconds: number;
  /** In US dollars. */
  readonly cost: number;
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

  const [generator, { prompt: livePrompt }] = await Promise.all([
    getPasswordGenerator(),
    getLiveSetup({ consistentRead: true }),
  ]);
  const { separator } = defaultGeneratorSettings;
  return Promise.all(
    Array.from({ length: count }, async () => {
      const seed = await generator.generateParts(defaultGeneratorSettings);
      const details = { parts: seed, separator };
      const [live, draft] = await Promise.all([
        measure(modelId, details, livePrompt, reasoning.live),
        measure(modelId, details, draftPrompt, reasoning.draft),
      ]);
      return { seed, live, draft };
    }),
  );
}

/** Takes the setup into use on the site at once. */
export async function saveSetup(setup: LiveSetup) {
  await requireAdmin();
  await saveLiveSetup(setup);
  refresh();
}

/** Seeds in one call to the judge, to have few calls open at once. */
const JUDGE_BATCH = 10;

/** Judges the Finnish of both passphrases of each sample. */
export async function judgeSamples(
  samples: Sample[],
): Promise<{ live: Verdict; draft: Verdict }[]> {
  await requireAdmin();

  const batches = Array.from(
    { length: Math.ceil(samples.length / JUDGE_BATCH) },
    (_, index) => samples.slice(index * JUDGE_BATCH, (index + 1) * JUDGE_BATCH),
  );
  const verdicts = await Promise.all(
    batches.map((batch) =>
      judge(
        batch.flatMap(({ seed, live, draft }) => [
          { seed, passphrase: live.passphrase },
          { seed, passphrase: draft.passphrase },
        ]),
      ),
    ),
  );
  const all = verdicts.flat();
  return samples.map((_, index) => ({
    live: all[index * 2],
    draft: all[index * 2 + 1],
  }));
}

async function measure(
  modelId: string,
  details: PhraseBuilderInput,
  system: string,
  reasoning: ReasoningLevel,
): Promise<Result> {
  let cost = 0;
  const model = wrapLanguageModel({
    model: gateway(modelId),
    middleware: {
      wrapGenerate: async ({ doGenerate }) => {
        const result = await doGenerate();
        cost = Number(result.providerMetadata?.gateway?.cost);
        return result;
      },
    },
  });
  const start = performance.now();
  const { passphrase } = await aiEnhance(details, model, system, reasoning);
  return { passphrase, seconds: (performance.now() - start) / 1000, cost };
}
