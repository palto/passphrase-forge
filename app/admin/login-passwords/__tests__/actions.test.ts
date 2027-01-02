import { expect, it, vi } from "vitest";
import { withAuth } from "@workos-inc/authkit-nextjs";
import { generateLoginPasswords } from "@/app/admin/login-passwords/actions";
import { defaultRules } from "@/app/passphrase/login-password-rules";
import { createLoginPasswords } from "@/app/passphrase/login-passwords";

vi.mock("@workos-inc/authkit-nextjs", () => ({ withAuth: vi.fn() }));
vi.mock("@/app/passphrase/login-passwords", () => ({
  readKotusWords: async () => [],
  createLoginPasswords: vi.fn(),
}));

const signedInAs = (role?: string) =>
  vi
    .mocked(withAuth)
    .mockResolvedValue({ role } as Awaited<ReturnType<typeof withAuth>>);
const models = { writer: "a/writer", proofreader: "b/proofreader" };

it("splits the passwords between agents and adds up the cost", async () => {
  signedInAs("admin");
  const password = { sentence: "Yö", password: "Yo", problems: [] };
  vi.mocked(createLoginPasswords).mockResolvedValue({
    passwords: [password],
    cost: 0.25,
  });

  const run = await generateLoginPasswords(25, models, defaultRules);

  expect(vi.mocked(createLoginPasswords).mock.calls).toEqual(
    [10, 10, 5].map((count) => [[], count, models, defaultRules]),
  );
  expect(run).toMatchObject({ passwords: Array(3).fill(password), cost: 0.75 });
});

it("generates nothing for other users", async () => {
  vi.mocked(createLoginPasswords).mockClear();
  signedInAs(undefined);

  await expect(
    generateLoginPasswords(10, models, defaultRules),
  ).rejects.toThrow();
  expect(createLoginPasswords).not.toHaveBeenCalled();
});
