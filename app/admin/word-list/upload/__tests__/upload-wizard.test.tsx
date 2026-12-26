import { Component, type PropsWithChildren } from "react";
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

class ErrorPage extends Component<PropsWithChildren> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  render = () => (this.state.failed ? "Error page" : this.props.children);
}

const fetchMock = vi.fn<typeof fetch>();

const renderWizard = () =>
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <ErrorPage>
        <UploadWizard />
      </ErrorPage>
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

  it.each(["saving fails", "the file is not UTF-8"])(
    "shows the error page when %s",
    async (reason) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      fetchMock.mockResolvedValue(new Response(null, { status: 500 }));
      renderWizard();
      if (reason === "saving fails") {
        choose("aalto");
        await screen.findByRole("status");
        next();
        next();
        fireEvent.click(
          screen.getByRole("button", { name: "Save as new version" }),
        );
      } else {
        choose(new Uint8Array([0x79, 0xf6]));
      }

      expect(await screen.findByText("Error page")).toBeInTheDocument();
      expect(push).not.toHaveBeenCalled();
    },
  );
});
