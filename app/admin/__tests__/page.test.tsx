import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { withAuth } from "@workos-inc/authkit-nextjs";
import AdminPage from "@/app/admin/page";

vi.mock("@workos-inc/authkit-nextjs", () => ({
  withAuth: vi.fn(),
  signOut: vi.fn(),
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));

const signedInAs = (role?: string) =>
  vi
    .mocked(withAuth)
    .mockResolvedValue({ user: {}, role } as Awaited<
      ReturnType<typeof withAuth>
    >);

describe("AdminPage", () => {
  beforeEach(() => {
    vi.mocked(withAuth).mockReset();
  });

  it("sends a logged-out visitor to login", async () => {
    // withAuth redirects by throwing when ensureSignedIn is set
    vi.mocked(withAuth).mockRejectedValue(new Error("NEXT_REDIRECT"));

    await expect(AdminPage()).rejects.toThrow("NEXT_REDIRECT");
    expect(withAuth).toHaveBeenCalledWith({ ensureSignedIn: true });
  });

  it.each([undefined, "member"])(
    "returns 404 for a signed-in user with role %s",
    async (role) => {
      signedInAs(role);

      await expect(AdminPage()).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
    },
  );

  it("shows the placeholder to an admin", async () => {
    signedInAs("admin");

    render(await AdminPage());

    expect(screen.getByText("placeholder")).toBeInTheDocument();
  });
});
