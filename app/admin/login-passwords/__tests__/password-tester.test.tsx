import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import {
  generateLoginPasswords,
  type Run,
  type RunEvent,
} from "@/app/admin/login-passwords/actions";
import { PasswordTester } from "@/app/admin/login-passwords/password-tester";
import type { Progress } from "@/app/passphrase/login-passwords";
import { defaultRules } from "@/app/passphrase/login-password-rules";
import messages from "@/messages/en.json";

vi.mock("@/app/admin/login-passwords/actions", () => ({
  generateLoginPasswords: vi.fn(),
}));

// Radix needs it for a switch in a form, and jsdom doesn't have it
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

/** Stays open until the returned controller closes it. */
function mockStream() {
  let controller!: ReadableStreamDefaultController<RunEvent>;
  const stream = new ReadableStream<RunEvent>({
    start(c) {
      controller = c;
    },
  });
  vi.mocked(generateLoginPasswords).mockResolvedValue(stream);
  return controller;
}
function mockRun(run: Run) {
  const controller = mockStream();
  controller.enqueue({ type: "done", run });
  controller.close();
}
const models = { writer: "a/writer", proofreader: "b/proofreader" };
const renderTester = () =>
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <PasswordTester modelIds={Object.values(models)} defaultModels={models} />
    </NextIntlClientProvider>,
  );
afterEach(cleanup);

it("generates with the chosen rules and shows why some were rejected", async () => {
  mockRun({
    seconds: 41.6,
    cost: 0.1234,
    passwords: [
      {
        sentence: "Kettu söi 47 nuppia",
        password: "Kettusoi47nuppia!",
        problems: [],
        verdict: { accepted: true, comment: "Hyvä" },
      },
      {
        sentence: "Kissa napasi 12 hiirtä",
        password: "Kissanapasi12hiirta!",
        problems: [],
        verdict: { accepted: false, comment: "Oikein: nappasi" },
      },
      {
        sentence: "Koira 5",
        password: "Koira5!",
        problems: ["words", "numbers"],
      },
    ],
  });
  renderTester();

  const write = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  write("Digits in a number", "2");
  write("Minimum length", "15");
  write("Maximum length", "");
  write("Special characters", "! ?");
  write("Extra instructions for the agent", "Kirjoita eläimistä.");
  fireEvent.click(screen.getByLabelText("Block consecutive characters"));
  fireEvent.click(screen.getByRole("button", { name: "Generate" }));

  expect(
    await screen.findByRole("heading", {
      name: "1 / 3 accepted, 42 s, $0.123",
    }),
  ).toBeInTheDocument();
  expect(
    screen.getByText("Proofreader rejected: Oikein: nappasi"),
  ).toBeInTheDocument();
  expect(
    screen.getByText("Wrong number of words, Wrong numbers"),
  ).toBeInTheDocument();
  expect(generateLoginPasswords).toHaveBeenCalledWith(1, models, {
    wordCount: 3,
    numberCount: 1,
    digits: 2,
    minLength: 15,
    maxLength: undefined,
    blockSimple: false,
    specialCharacters: "!?",
    extraInstructions: "Kirjoita eläimistä.",
  });
});

it("can leave out proofreading", async () => {
  mockRun({
    seconds: 20,
    cost: 0.1,
    passwords: [
      { sentence: "Kissa 5", password: "Kissa5", problems: ["words"] },
      {
        sentence: "Leijona näki 5 nuorta",
        password: "Leijonanaki5nuorta",
        problems: [],
      },
    ],
  });
  renderTester();

  fireEvent.click(screen.getByLabelText("Proofread the sentences"));
  fireEvent.click(screen.getByRole("button", { name: "Generate" }));

  expect(
    await screen.findByRole("heading", { name: /^1 \/ 2 accepted/ }),
  ).toBeInTheDocument();
  expect(generateLoginPasswords).toHaveBeenLastCalledWith(
    1,
    { writer: "a/writer", proofreader: undefined },
    defaultRules,
  );
});

it("shows the steps and thinking of the agent while it works", async () => {
  const controller = mockStream();
  renderTester();
  fireEvent.click(screen.getByRole("button", { name: "Generate" }));
  expect(
    await screen.findByText("Waiting for the agent..."),
  ).toBeInTheDocument();

  const report = (progress: Progress) =>
    controller.enqueue({ type: "progress", agent: 0, progress });
  report({ type: "thinking", text: "I need " });
  report({ type: "thinking", text: "animals." });
  report({
    type: "draw",
    filter: {
      type: "substantiivi",
      minLength: 4,
      maxLength: 6,
      pattern: "^k",
      macSafe: true,
    },
    poolSize: 1200,
    words: ["karhu", "kettu"],
  });
  report({
    type: "check",
    drafts: [
      { sentence: "Karhu söi 5 kalaa", problems: [] },
      { sentence: "Kettu söi 5 kalaa", problems: ["simple"] },
    ],
  });
  report({ type: "proofread" });

  expect(await screen.findByText("Proofreading")).toBeInTheDocument();
  expect(screen.getByText("I need animals.")).toBeInTheDocument();
  expect(
    screen.getByText(
      "Drew 2 of 1,200 words: nouns, 4–6 letters, pattern ^k, no consecutive characters",
    ),
  ).toBeInTheDocument();
  expect(screen.getByText("karhu, kettu")).toBeInTheDocument();
  expect(screen.getByText("Checked sentences: 1 / 2 pass")).toBeInTheDocument();
  expect(screen.queryByRole("table")).not.toBeInTheDocument();

  controller.enqueue({
    type: "done",
    run: { passwords: [], seconds: 1, cost: 0 },
  });
  controller.close();
  // The button changes back when the live view is gone
  await screen.findByRole("button", { name: "Generate" });
  expect(screen.getByRole("table")).toBeInTheDocument();
  // Stays available with the run
  expect(screen.getByText("I need animals.")).toBeInTheDocument();
});
