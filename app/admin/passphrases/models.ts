import type { ReasoningLevel } from "@/app/passphrase/ai/core";

export type TestModel = {
  readonly id: string;
  /** The thinking levels the model supports, besides its default. */
  readonly levels: ReasoningLevel[];
};

type GatewayModel = {
  id: string;
  type: string;
  reasoning_options?: { type: string; values?: ReasoningLevel[] }[];
};

/** The gateway's public list, because the one in the AI SDK has no levels. */
export async function getTestModels(): Promise<TestModel[]> {
  const response = await fetch("https://ai-gateway.vercel.sh/v1/models");
  const { data }: { data: GatewayModel[] } = await response.json();
  return (
    data
      // Batch models can't be called directly
      .filter(({ id, type }) => type === "language" && !id.endsWith("-batch"))
      .map(({ id, reasoning_options = [] }) => ({
        id,
        levels: getLevels(reasoning_options),
      }))
      .sort((a, b) => (a.id < b.id ? -1 : 1))
  );
}

function getLevels(
  options: NonNullable<GatewayModel["reasoning_options"]>,
): ReasoningLevel[] {
  const effort = options.find(({ type }) => type === "effort");
  if (effort?.values) return effort.values;
  // Some models can only turn thinking off
  return options.some(({ type }) => type === "toggle") ? ["none"] : [];
}
