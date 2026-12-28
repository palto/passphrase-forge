import { PassphraseDetails } from "@/app/passphrase/password-generator";
import { enhanceWithGpt6Luna } from "@/app/passphrase/ai/gpt-6-luna";
import { enhanceWithGpt41 } from "@/app/passphrase/ai/gpt-4.1";
import { enhanceWithGptOss120b } from "@/app/passphrase/ai/gpt-oss-120b";

/**
 * Type for building phrases from word and digit parts
 * Takes seed parts and returns a complete phrase string
 */
export type PhraseBuilder = (details: PhraseBuilderInput) => Promise<string>;

/**
 * Input for phrase builders - parts and separator without the final passphrase
 */
export type PhraseBuilderInput = Omit<PassphraseDetails, "passphrase">;

/**
 * Registry of phrase builders by mode name
 */
const phraseBuilders = {
  basic: async (details: PhraseBuilderInput) =>
    details.parts.sort(() => Math.random() - 0.5).join(details.separator),
  "gpt-6-luna": enhanceWithGpt6Luna,
  "gpt-4.1": enhanceWithGpt41,
  "gpt-oss-120b": enhanceWithGptOss120b,
} as const satisfies Record<string, PhraseBuilder>;

/**
 * Available generator mode types
 */
export type GeneratorMode = keyof typeof phraseBuilders;

/**
 * Get a phrase builder by mode name
 */
export function getPhraseBuilder(mode: GeneratorMode): PhraseBuilder {
  return phraseBuilders[mode];
}
