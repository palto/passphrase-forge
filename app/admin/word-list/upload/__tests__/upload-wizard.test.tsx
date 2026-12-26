import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { UploadWizard } from "@/app/admin/word-list/upload/upload-wizard";
import messages from "@/messages/en.json";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const fetchMock = vi.fn<typeof fetch>();

const renderWizard = () =>
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <UploadWizard />
    </NextIntlClientProvider>,
  );

const choose = (content: BlobPart) =>
  fireEvent.change(screen.getByLabelText("Word list file"), {
    target: { files: [new File([content], "words.txt")] },
  });

const next = () =>
  fireEvent.click(screen.getByRole("button", { name: "Next" }));

describe("UploadWizard", () => {
  beforeEach(() => {
    push.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("guides from file to cleaned result", async () => {
    renderWizard();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();

    choose(
      "Hakusana\tHomonymia\nala\u2011\t\nkuusi\t1\nkuusi\t2\nprima vista\t",
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Kotus table: 4 rows.",
    );

    next();
    expect(screen.getByText("1 word affected")).toBeInTheDocument();
    expect(screen.getByText("1 duplicate")).toBeInTheDocument();

    next();
    expect(screen.getByText("Words").nextSibling).toHaveTextContent("3");
    expect(screen.getByText("ala, kuusi, prima vista")).toBeInTheDocument();
  });

  it("keeps dashes when that cleaning is switched off", async () => {
    renderWizard();
    choose("suur-");
    await screen.findByRole("status");

    next();
    fireEvent.click(
      screen.getByRole("switch", { name: /Remove dashes from the start/ }),
    );
    next();

    expect(screen.getByText("suur-")).toBeInTheDocument();
  });

  it("saves the cleaned words and opens the new version", async () => {
    fetchMock.mockResolvedValue(Response.json({ id: "versions/x" }));
    renderWizard();
    choose("suur-\nsuur");
    await screen.findByRole("status");
    next();
    next();
    fireEvent.click(
      screen.getByRole("button", { name: "Save as new version" }),
    );

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith("/admin?version=versions%2Fx"),
    );
    expect(JSON.parse(fetchMock.mock.calls[0][1]?.body as string)).toEqual({
      name: "words.txt",
      words: ["suur"],
    });
  });

  it("shows an error when saving fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fetchMock.mockResolvedValue(new Response(null, { status: 500 }));
    renderWizard();
    choose("aalto");
    await screen.findByRole("status");
    next();
    next();
    fireEvent.click(
      screen.getByRole("button", { name: "Save as new version" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("Saving failed");
    expect(push).not.toHaveBeenCalled();
  });

  it.each([
    ["non-UTF-8 text", new Uint8Array([0x79, 0xf6]), "The file is not UTF-8"],
    ["an empty file", "\n", "The file has no words"],
  ])("rejects %s", async (_, content, message) => {
    renderWizard();
    choose(content);

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(message),
    );
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });
});
