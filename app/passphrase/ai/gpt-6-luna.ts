import { LanguageModel } from "ai";
import { createGateway } from "@ai-sdk/gateway";
import { aiEnhance } from "@/app/passphrase/ai/core";
import type { PhraseBuilderInput } from "@/app/passphrase/phrase-builder";

/**
 * Cached GPT-6 Luna model instance
 * Lazy initialized on first use to avoid unnecessary gateway creation
 */
let cachedGpt6LunaModel: LanguageModel | null = null;

/**
 * Get or create the GPT-6 Luna model instance
 * Uses singleton pattern to reuse the model across all calls
 */
function getGpt6LunaModel(): LanguageModel {
  if (!cachedGpt6LunaModel) {
    const gateway = createGateway({
      // OIDC authentication is automatic on Vercel deployments
      // Locally, authentication is handled via vercel env pull
    });
    cachedGpt6LunaModel = gateway("openai/gpt-6-luna");
  }
  return cachedGpt6LunaModel;
}

/**
 * Enhance a passphrase using GPT-6 Luna
 * Gateway and model are created once and cached for reuse
 */
export async function enhanceWithGpt6Luna(
  details: PhraseBuilderInput,
): Promise<string> {
  const model = getGpt6LunaModel();
  return (await aiEnhance(details, model)).passphrase;
}
