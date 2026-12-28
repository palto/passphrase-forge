import { beforeEach, expect, it, vi } from "vitest";
import { withAuth } from "@workos-inc/authkit-nextjs";
import { generateSamples } from "@/app/admin/passphrases/actions";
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
    .mockImplementation(async (details) => ({
      ...details,
      passphrase: "Yö-on-1-pitkä",
    }));
});

it("runs the prompt with the chosen model and returns the seeds", async () => {
  signedInAs("admin");

  const samples = await generateSamples("openai/gpt-4.1", 2);

  expect(samples).toEqual(
    Array(2).fill({
      seed: ["yö", "yö", "yö", expect.stringMatching(/^[1-9]$/)],
      passphrase: "Yö-on-1-pitkä",
    }),
  );
  expect(aiEnhance).toHaveBeenCalledWith(
    { parts: samples[0].seed, separator: "-" },
    expect.objectContaining({ modelId: "openai/gpt-4.1" }),
  );
});

it("makes no model calls for non-admins", async () => {
  signedInAs("member");

  await expect(generateSamples("openai/gpt-6-luna", 1)).rejects.toThrow(
    "NEXT_HTTP_ERROR_FALLBACK;404",
  );
  expect(aiEnhance).not.toHaveBeenCalled();
});
