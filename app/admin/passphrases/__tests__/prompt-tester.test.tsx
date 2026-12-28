import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { comparePrompts } from "@/app/admin/passphrases/actions";
import { PromptTester } from "@/app/admin/passphrases/prompt-tester";
import messages from "@/messages/en.json";

vi.mock("@/app/admin/passphrases/actions", () => ({
  comparePrompts: vi.fn(),
}));

beforeEach(() => {
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <PromptTester
        modelIds={["openai/gpt-4.1", "openai/gpt-6-luna"]}
        livePrompt="Live rules"
      />
    </NextIntlClientProvider>,
  );
});
afterEach(cleanup);

const compare = () =>
  fireEvent.click(screen.getByRole("button", { name: "Compare" }));
const draftBox = () => screen.getByLabelText("Draft prompt");
const writeDraft = (value: string) =>
  fireEvent.change(draftBox(), { target: { value } });

it("shows both passphrases for each seed with their failed checks", async () => {
  vi.mocked(comparePrompts).mockResolvedValue([
    { seed: ["yö", "5"], live: "Yö-on-5-tuntia", draft: "yö-kestää" },
    {
      seed: ["kuu", "3"],
      live: "Kuu-loistaa-3-yötä",
      draft: "3-Kuuta-on-yössä",
    },
  ]);
  writeDraft("Draft rules");
  compare();

  expect(
    await screen.findByRole("columnheader", {
      name: "Live prompt 2 / 2 pass the checks",
    }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("columnheader", { name: "Draft 1 / 2 pass the checks" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("row", {
      name: "yö, 5 Yö-on-5-tuntia yö-kestää Number missing, No capital letter, Not 4–7 words",
    }),
  ).toBeInTheDocument();
  expect(comparePrompts).toHaveBeenCalledWith(
    "openai/gpt-6-luna",
    10,
    "Draft rules",
  );
});

it("starts from the live prompt and can return to it", () => {
  expect(draftBox()).toHaveValue("Live rules");

  writeDraft("Draft rules");
  fireEvent.click(screen.getByRole("button", { name: "Reset to live prompt" }));

  expect(draftBox()).toHaveValue("Live rules");
});

it("keeps earlier runs with the draft they used", async () => {
  vi.mocked(comparePrompts).mockResolvedValue([]);
  writeDraft("First draft");
  compare();
  await screen.findByRole("heading", { name: "openai/gpt-6-luna" });

  writeDraft("Second draft");
  fireEvent.change(screen.getByLabelText("Model"), {
    target: { value: "openai/gpt-4.1" },
  });
  compare();
  await screen.findByRole("heading", { name: "openai/gpt-4.1" });

  expect(
    screen.getAllByRole("heading").map(({ textContent }) => textContent),
  ).toEqual(["openai/gpt-4.1", "openai/gpt-6-luna"]);
  expect(screen.getByText("First draft")).toBeInTheDocument();
});
