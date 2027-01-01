import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { get } from "@vercel/global-config";
import { aiEnhance, systemPrompt } from "@/app/passphrase/ai/core";
import {
  getLivePhraseBuilder,
  saveLiveSetup,
  type LiveSetup,
} from "@/app/passphrase/live-setup";

vi.mock("@vercel/global-config", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@vercel/global-config")>()),
  get: vi.fn(),
}));
vi.mock("@/app/passphrase/ai/core", () => ({
  aiEnhance: vi.fn(async (details) => ({ ...details, passphrase: "Lause" })),
  systemPrompt: "Code prompt",
}));

const details = { parts: ["yö", "5"], separator: "-" };
const setup: LiveSetup = {
  modelId: "openai/gpt-4.1",
  prompt: "Saved prompt",
  reasoning: "low",
};

beforeEach(() => {
  vi.stubEnv(
    "GLOBAL_CONFIG",
    "https://global-config.vercel.com/ecfg_1?token=x",
  );
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("generates with the setup in the code until one is saved", async () => {
  await (
    await getLivePhraseBuilder()
  )(details);
  expect(aiEnhance).toHaveBeenLastCalledWith(
    details,
    expect.objectContaining({ modelId: "openai/gpt-6-luna" }),
    systemPrompt,
    "provider-default",
  );

  vi.mocked(get).mockResolvedValue(setup);
  expect(await (await getLivePhraseBuilder())(details)).toBe("Lause");
  expect(aiEnhance).toHaveBeenLastCalledWith(
    details,
    expect.objectContaining({ modelId: "openai/gpt-4.1" }),
    "Saved prompt",
    "low",
  );
});

it("saves the setup as one item for the environment", async () => {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({}));
  vi.stubGlobal("fetch", fetchMock);

  await saveLiveSetup(setup);

  expect(JSON.parse(fetchMock.mock.calls[0][1]?.body as string)).toEqual({
    items: [
      {
        operation: "upsert",
        key: "passphrase-setup-development",
        value: setup,
      },
    ],
  });
});
