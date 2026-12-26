import { beforeEach, expect, it, vi } from "vitest";
import { withAuth } from "@workos-inc/authkit-nextjs";
import { POST } from "@/app/admin/word-list/versions/route";
import { saveVersion } from "@/app/passphrase/word-list-versions";

vi.mock("@workos-inc/authkit-nextjs", () => ({ withAuth: vi.fn() }));
vi.mock("@/app/passphrase/word-list-versions", () => ({
  saveVersion: vi.fn(),
}));

const signedInAs = (role?: string) =>
  vi
    .mocked(withAuth)
    .mockResolvedValue({ role } as Awaited<ReturnType<typeof withAuth>>);

const post = (body: unknown) =>
  POST(
    new Request("https://example.com/admin/word-list/versions", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );

const upload = {
  name: "a.txt",
  words: ["aalto", "prima vista", "3D-tulostin"],
};

beforeEach(() => {
  vi.mocked(saveVersion).mockReset().mockResolvedValue("v1");
});

it("saves an admin's upload", async () => {
  signedInAs("admin");

  const response = await post(upload);

  expect(response.status).toBe(201);
  expect(await response.json()).toEqual({ id: "v1" });
  expect(saveVersion).toHaveBeenCalledWith(upload.name, upload.words);
});

it.each([undefined, "member"])("rejects role %s", async (role) => {
  signedInAs(role);

  expect((await post(upload)).status).toBe(404);
  expect(saveVersion).not.toHaveBeenCalled();
});
