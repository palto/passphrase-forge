import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { withAuth } from "@workos-inc/authkit-nextjs";
import { NextIntlClientProvider } from "next-intl";
import AdminPage from "@/app/admin/page";
import messages from "@/messages/en.json";

vi.mock("@workos-inc/authkit-nextjs", () => ({
  withAuth: vi.fn(),
  signOut: vi.fn(),
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));

const props = (searchParams: Record<string, string> = {}) => ({
  searchParams: Promise.resolve(searchParams),
});

const fetchMock = vi.fn<typeof fetch>();

const wordListFile = (text: string, headers?: HeadersInit) =>
  fetchMock.mockResolvedValue(new Response(text, { headers }));

const renderPage = async (searchParams?: Record<string, string>) =>
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      {await AdminPage(props(searchParams))}
    </NextIntlClientProvider>,
  );

const manyWords = Array.from({ length: 250 }, (_, i) => `sana${i + 1}`);

const signedInAs = (role?: string) =>
  vi
    .mocked(withAuth)
    .mockResolvedValue({ user: {}, role } as Awaited<
      ReturnType<typeof withAuth>
    >);

describe("AdminPage", () => {
  beforeEach(() => {
    vi.mocked(withAuth).mockReset();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("NEXT_PUBLIC_WORD_LIST_URL", "https://example.com/words.txt");
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("sends a logged-out visitor to login", async () => {
    // withAuth redirects by throwing when ensureSignedIn is set
    vi.mocked(withAuth).mockRejectedValue(new Error("NEXT_REDIRECT"));

    await expect(AdminPage(props())).rejects.toThrow("NEXT_REDIRECT");
    expect(withAuth).toHaveBeenCalledWith({ ensureSignedIn: true });
  });

  it.each([undefined, "member"])(
    "returns 404 for a signed-in user with role %s",
    async (role) => {
      signedInAs(role);

      await expect(AdminPage(props())).rejects.toThrow(
        "NEXT_HTTP_ERROR_FALLBACK;404",
      );
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("shows an admin the file details and words", async () => {
    signedInAs("admin");
    wordListFile("aalto\r\n\nyö\n", {
      "last-modified": "Fri, 02 Jan 2026 10:00:00 GMT",
    });

    await renderPage();

    expect(screen.getByText("Words").nextSibling).toHaveTextContent("2");
    expect(screen.getByText("Empty lines").nextSibling).toHaveTextContent("2");
    expect(screen.getByText("Last modified").nextSibling).toHaveTextContent(
      "Jan 2, 2026",
    );
    expect(
      screen.getByRole("link", { name: "https://example.com/words.txt" }),
    ).toHaveAttribute("href", "https://example.com/words.txt");
    expect(screen.getByRole("row", { name: "3 yö" })).toBeInTheDocument();
  });

  it("searches words case-insensitively and keeps their line numbers", async () => {
    signedInAs("admin");
    wordListFile("aalto\nÄiti\nisoäiti");

    await renderPage({ q: "äiti" });

    expect(screen.getByText("2 words")).toBeInTheDocument();
    expect(screen.queryByText("aalto")).not.toBeInTheDocument();
    expect(screen.getByRole("row", { name: "2 Äiti" })).toBeInTheDocument();
    expect(screen.getByRole("row", { name: "3 isoäiti" })).toBeInTheDocument();
  });

  it("pages through the words and keeps the search", async () => {
    signedInAs("admin");
    wordListFile(manyWords.join("\n"));

    await renderPage({ q: "sana", page: "2" });

    expect(screen.getByText("Size").nextSibling).toHaveTextContent("2 kB");
    expect(screen.getByText("Page 2 / 3")).toBeInTheDocument();
    expect(screen.queryByText("sana100")).not.toBeInTheDocument();
    expect(screen.getByText("sana101")).toBeInTheDocument();
    expect(screen.getByText("sana200")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Next" })).toHaveAttribute(
      "href",
      "/admin?q=sana&page=3",
    );
  });

  it.each([
    ["99", "Page 3 / 3"],
    ["-1", "Page 1 / 3"],
    ["abc", "Page 1 / 3"],
  ])("limits page %s to the available pages", async (page, expected) => {
    signedInAs("admin");
    wordListFile(manyWords.join("\n"));

    await renderPage({ page });

    expect(screen.getByText(expected)).toBeInTheDocument();
  });

  it("shows an error when the file cannot be loaded", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    signedInAs("admin");
    fetchMock.mockResolvedValue(new Response("", { status: 404 }));

    await renderPage();

    expect(screen.getByRole("alert")).toBeInTheDocument();
  });
});
