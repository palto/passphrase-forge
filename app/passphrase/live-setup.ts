import "server-only";
import { gateway } from "@ai-sdk/gateway";
import {
  aiEnhance,
  systemPrompt,
  type ReasoningLevel,
} from "@/app/passphrase/ai/core";
import type { PhraseBuilder } from "@/app/passphrase/phrase-builder";
import {
  getGlobalConfigValue,
  setGlobalConfigValue,
} from "@/lib/global-config";

/** What the site generates passphrases with. */
export type LiveSetup = {
  readonly modelId: string;
  readonly prompt: string;
  readonly reasoning: ReasoningLevel;
};

// Each environment has its own setup, so previews can't change production
const key = `passphrase-setup-${process.env.VERCEL_ENV ?? "development"}`;

/** Used until a setup is saved. */
const defaultSetup: LiveSetup = {
  modelId: "openai/gpt-6-luna",
  prompt: systemPrompt,
  reasoning: "provider-default",
};

export async function getLiveSetup(options?: {
  consistentRead: boolean;
}): Promise<LiveSetup> {
  return (await getGlobalConfigValue<LiveSetup>(key, options)) ?? defaultSetup;
}

/** Takes the setup into use in place of the earlier one. */
export async function saveLiveSetup(setup: LiveSetup) {
  await setGlobalConfigValue(key, setup);
}

/** Writes phrases with the setup that is live now. */
export async function getLivePhraseBuilder(): Promise<PhraseBuilder> {
  const { modelId, prompt, reasoning } = await getLiveSetup();
  const model = gateway(modelId);
  return async (details) =>
    (await aiEnhance(details, model, prompt, reasoning)).passphrase;
}
