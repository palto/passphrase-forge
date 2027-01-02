import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import {
  comparePrompts,
  judgeSamples,
  saveSetup,
} from "@/app/admin/passphrases/actions";
import { PromptTester } from "@/app/admin/passphrases/prompt-tester";
import messages from "@/messages/en.json";

vi.mock("@/app/admin/passphrases/actions", () => ({
  comparePrompts: vi.fn(),
  judgeSamples: vi.fn(),
  saveSetup: vi.fn(),
}));

beforeEach(() => {
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <PromptTester
        models={[
          { id: "openai/gpt-4.1", levels: [] },
          { id: "openai/gpt-6-luna", levels: ["none", "low"] },
        ]}
        liveSetup={{
          modelId: "openai/gpt-6-luna",
          prompt: "Live rules",
          reasoning: "provider-default",
        }}
      />
    </NextIntlClientProvider>,
  );
});
afterEach(cleanup);

const compare = () =>
  fireEvent.click(screen.getByRole("button", { name: "Compare" }));
const draftBox = () => screen.getByLabelText("Draft prompt");
const chooseModel = async (search: string, id: string) => {
  fireEvent.click(screen.getByLabelText("Model"));
  fireEvent.change(await screen.findByPlaceholderText("Search models"), {
    target: { value: search },
  });
  const list = within(screen.getByRole("listbox"));
  await waitFor(() => expect(list.getAllByRole("option")).toHaveLength(1));
  fireEvent.click(list.getByRole("option", { name: id }));
};
const draftLevel = () => screen.getByLabelText("Thinking, draft");
const writeDraft = (value: string) =>
  fireEvent.change(draftBox(), { target: { value } });

it("shows both passphrases for each seed with their failed checks", async () => {
  vi.mocked(comparePrompts).mockResolvedValue([
    {
      seed: ["yö", "5"],
      live: { passphrase: "Yö-on-5-tuntia", seconds: 3.04, cost: 0.0002 },
      draft: { passphrase: "yö-kestää", seconds: 0.8, cost: 0.00002 },
    },
    {
      seed: ["kuu", "3"],
      live: { passphrase: "Kuu-loistaa-3-yötä", seconds: 2, cost: 0.0001 },
      draft: { passphrase: "3-Kuuta-on-yössä", seconds: 0.7, cost: 0.00004 },
    },
  ]);
  writeDraft("Draft rules");
  fireEvent.change(draftLevel(), { target: { value: "none" } });
  compare();

  expect(
    await screen.findByRole("columnheader", {
      name: "Live prompt 2 / 2 pass the checks Thinking: Default, median 3.0 s $0.15 per 1,000",
    }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("columnheader", {
      name: "Draft 1 / 2 pass the checks Thinking: none, median 0.8 s $0.03 per 1,000",
    }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("row", {
      name: "yö, 5 Yö-on-5-tuntia 3.0 s yö-kestää 0.8 s Number missing, No capital letter, Not 4–7 words",
    }),
  ).toBeInTheDocument();
  expect(comparePrompts).toHaveBeenCalledWith(
    "openai/gpt-6-luna",
    10,
    "Draft rules",
    { live: "provider-default", draft: "none" },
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
  await chooseModel("4.1", "openai/gpt-4.1");
  compare();
  await screen.findByRole("heading", { name: "openai/gpt-4.1" });

  expect(
    screen.getAllByRole("heading").map(({ textContent }) => textContent),
  ).toEqual(["openai/gpt-4.1", "openai/gpt-6-luna"]);
  expect(screen.getByText("First draft")).toBeInTheDocument();
});

it("offers the levels of the chosen model", async () => {
  expect(draftLevel()).toHaveTextContent("Defaultnonelow");
  fireEvent.change(draftLevel(), { target: { value: "low" } });

  await chooseModel("4.1", "openai/gpt-4.1");

  expect(draftLevel()).toHaveValue("provider-default");
  expect(draftLevel()).toHaveTextContent(/^Default$/);
});

it("judges the Finnish of a run on request", async () => {
  const good = { id: 1, comment: "Hyvä", related: 2 };
  const verdict = { ...good, grammar: true, sense: true, easy: true };
  const result = { seconds: 1, cost: 0 };
  const samples = [
    {
      seed: ["yö", "kuu", "5"],
      live: { ...result, passphrase: "Yö-kesti-5-tuntia" },
      draft: { ...result, passphrase: "Yö-kuutaa-5-kuu" },
    },
  ];
  vi.mocked(comparePrompts).mockResolvedValue(samples);
  vi.mocked(judgeSamples).mockResolvedValue([
    {
      live: verdict,
      draft: { ...verdict, grammar: false, comment: "Väärä muoto", related: 1 },
    },
  ]);
  compare();
  fireEvent.click(
    await screen.findByRole("button", { name: "Judge the Finnish" }),
  );

  expect(
    await screen.findByText(
      "Good Finnish 100%, recognisable seed words 2.0 of 2",
    ),
  ).toBeInTheDocument();
  expect(
    screen.getByText("Good Finnish 0%, recognisable seed words 1.0 of 2"),
  ).toBeInTheDocument();
  expect(screen.getByText("Väärä muoto")).toBeInTheDocument();
  expect(screen.queryByText("Hyvä")).not.toBeInTheDocument();
  expect(judgeSamples).toHaveBeenCalledWith(samples);
});

it("saves the draft with its model and thinking level", async () => {
  const save = screen.getByRole("button", { name: "Save and take into use" });
  expect(save).toBeDisabled();

  writeDraft("Draft rules");
  fireEvent.change(draftLevel(), { target: { value: "low" } });
  fireEvent.click(save);

  await waitFor(() =>
    expect(saveSetup).toHaveBeenCalledWith({
      modelId: "openai/gpt-6-luna",
      prompt: "Draft rules",
      reasoning: "low",
    }),
  );
});
