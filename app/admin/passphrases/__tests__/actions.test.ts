import { beforeEach, expect, it, vi } from "vitest";
import { withAuth } from "@workos-inc/authkit-nextjs";
import { comparePrompts } from "@/app/admin/passphrases/actions";
import { aiEnhance } from "@/app/passphrase/ai/core";
import { PasswordGenerator } from "@/app/passphrase/password-generator";

vi.mock("@workos-inc/authkit-nextjs", () => ({ withAuth: vi.fn() }));
vi.mock("@/app/passphrase/ai/core", () => ({ aiEnhance: vi.fn() }));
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
    .mockImplementation(async (details, _model, system = "live") => ({
      ...details,
      passphrase: `${system}: ${details.parts.join("-")}`,
    }));
});

it("runs both prompts on the same seeds with the chosen model", async () => {
  signedInAs("admin");

  const samples = await comparePrompts("openai/gpt-4.1", 2, "draft");

  expect(samples).toHaveLength(2);
  for (const { seed, live, draft } of samples) {
    expect(seed).toEqual(["yö", "yö", "yö", expect.stringMatching(/^[1-9]$/)]);
    expect(live).toBe(`live: ${seed.join("-")}`);
    expect(draft).toBe(`draft: ${seed.join("-")}`);
  }
  expect(vi.mocked(aiEnhance).mock.calls.map(([, model]) => model)).toEqual(
    Array(4).fill(expect.objectContaining({ modelId: "openai/gpt-4.1" })),
  );
});

it("makes no model calls for non-admins", async () => {
  signedInAs("member");

  await expect(comparePrompts("openai/gpt-6-luna", 1, "draft")).rejects.toThrow(
    "NEXT_HTTP_ERROR_FALLBACK;404",
  );
  expect(aiEnhance).not.toHaveBeenCalled();
});
