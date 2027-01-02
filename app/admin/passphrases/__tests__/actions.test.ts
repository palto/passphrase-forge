import { beforeEach, expect, it, vi } from "vitest";
import { withAuth } from "@workos-inc/authkit-nextjs";
import {
  comparePrompts,
  judgeSamples,
  saveSetup,
  type Sample,
} from "@/app/admin/passphrases/actions";
import { judge } from "@/app/admin/passphrases/judge";
import { aiEnhance } from "@/app/passphrase/ai/core";
import { saveLiveSetup } from "@/app/passphrase/live-setup";
import { PasswordGenerator } from "@/app/passphrase/password-generator";

vi.mock("@workos-inc/authkit-nextjs", () => ({ withAuth: vi.fn() }));
vi.mock("@/app/admin/passphrases/judge", () => ({ judge: vi.fn() }));
vi.mock("@/app/passphrase/ai/core", () => ({ aiEnhance: vi.fn() }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/app/passphrase/live-setup", () => ({
  getLiveSetup: async () => ({ prompt: "live" }),
  saveLiveSetup: vi.fn(),
}));
vi.mock("@/app/passphrase/server", () => ({
  getPasswordGenerator: async () => PasswordGenerator.fromText("yö"),
}));

const signedInAs = (role?: string) =>
  vi
    .mocked(withAuth)
    .mockResolvedValue({ role } as Awaited<ReturnType<typeof withAuth>>);

beforeEach(() => {
  vi.mocked(aiEnhance)
    .mockReset()
    .mockImplementation(async (details, _model, system) => ({
      ...details,
      passphrase: `${system}: ${details.parts.join("-")}`,
    }));
});

it("runs both prompts on the same seeds with the chosen model", async () => {
  signedInAs("admin");

  const samples = await comparePrompts("openai/gpt-6-luna", 2, "draft", {
    live: "provider-default",
    draft: "none",
  });

  expect(samples).toHaveLength(2);
  for (const { seed, live, draft } of samples) {
    expect(seed).toEqual(["yö", "yö", "yö", expect.stringMatching(/^[1-9]$/)]);
    expect(live.passphrase).toBe(`live: ${seed.join("-")}`);
    expect(draft.passphrase).toBe(`draft: ${seed.join("-")}`);
    expect(live.seconds).toBeGreaterThanOrEqual(0);
  }
  expect(vi.mocked(aiEnhance).mock.calls.map(([, model]) => model)).toEqual(
    Array(4).fill(expect.objectContaining({ modelId: "openai/gpt-6-luna" })),
  );
  expect(
    vi
      .mocked(aiEnhance)
      .mock.calls.map(([, , system, reasoning]) => [system, reasoning])
      .sort(),
  ).toEqual([
    ["draft", "none"],
    ["draft", "none"],
    ["live", "provider-default"],
    ["live", "provider-default"],
  ]);
});

it("makes no model calls for non-admins", async () => {
  signedInAs("member");

  await expect(
    comparePrompts("openai/gpt-6-luna", 1, "draft", {
      live: "none",
      draft: "none",
    }),
  ).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
  expect(aiEnhance).not.toHaveBeenCalled();
});

const sample = (index: number): Sample => ({
  seed: ["yö", String(index)],
  live: { passphrase: `live ${index}`, seconds: 1, cost: 0 },
  draft: { passphrase: `draft ${index}`, seconds: 1, cost: 0 },
});

it("gives each passphrase its own verdict across batches", async () => {
  signedInAs("admin");
  vi.mocked(judge).mockImplementation(async (passphrases) =>
    passphrases.map(({ passphrase }, index) => ({
      id: index + 1,
      comment: passphrase,
      grammar: true,
      sense: true,
      easy: true,
      related: 1,
    })),
  );

  const verdicts = await judgeSamples(
    Array.from({ length: 12 }, (_, index) => sample(index)),
  );

  expect(judge).toHaveBeenCalledTimes(2);
  expect(
    verdicts.map(({ live, draft }) => [live.comment, draft.comment]),
  ).toEqual(
    Array.from({ length: 12 }, (_, index) => [
      `live ${index}`,
      `draft ${index}`,
    ]),
  );
});

it("judges nothing for non-admins", async () => {
  vi.mocked(judge).mockClear();
  signedInAs("member");

  await expect(judgeSamples([sample(1)])).rejects.toThrow(
    "NEXT_HTTP_ERROR_FALLBACK;404",
  );
  expect(judge).not.toHaveBeenCalled();
});

it("saves the setup only for admins", async () => {
  const setup = {
    modelId: "openai/gpt-6-luna",
    prompt: "draft",
    reasoning: "low",
  } as const;
  signedInAs("member");
  await expect(saveSetup(setup)).rejects.toThrow(
    "NEXT_HTTP_ERROR_FALLBACK;404",
  );
  expect(saveLiveSetup).not.toHaveBeenCalled();

  signedInAs("admin");
  await saveSetup(setup);
  expect(saveLiveSetup).toHaveBeenCalledWith(setup);
});
