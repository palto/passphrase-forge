import { expect, it, vi } from "vitest";
import { withAuth } from "@workos-inc/authkit-nextjs";
import { generateLoginPasswords } from "@/app/admin/login-passwords/actions";
import { defaultRules } from "@/app/passphrase/login-password-rules";
import { createLoginPasswords } from "@/app/passphrase/login-passwords";

vi.mock("@workos-inc/authkit-nextjs", () => ({ withAuth: vi.fn() }));
vi.mock("@/app/passphrase/login-passwords", () => ({
  createLoginPasswords: vi.fn(),
}));

const signedInAs = (role?: string) =>
  vi
    .mocked(withAuth)
    .mockResolvedValue({ role } as Awaited<ReturnType<typeof withAuth>>);
const models = { writer: "a/writer", proofreader: "b/proofreader" };

it("streams what each agent does and then the passwords", async () => {
  signedInAs("admin");
  const passwords = [{ sentence: "Yö", password: "Yo", problems: [] }];
  const progress = { type: "proofread" } as const;
  vi.mocked(createLoginPasswords).mockImplementation(
    async (_count, _models, _rules, onProgress) => {
      onProgress?.(0, progress);
      return { passwords, cost: 0.25 };
    },
  );

  const stream = await generateLoginPasswords(1, models, defaultRules);

  expect(await Array.fromAsync(stream)).toEqual([
    { type: "progress", agent: 0, progress },
    {
      type: "done",
      run: { passwords, cost: 0.25, seconds: expect.any(Number) },
    },
  ]);
  expect(createLoginPasswords).toHaveBeenCalledWith(
    1,
    models,
    defaultRules,
    expect.any(Function),
  );
});

it("generates nothing for other users", async () => {
  vi.mocked(createLoginPasswords).mockClear();
  signedInAs(undefined);

  await expect(
    generateLoginPasswords(10, models, defaultRules),
  ).rejects.toThrow();
  expect(createLoginPasswords).not.toHaveBeenCalled();
});
