import { expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { generateLoginPasswords } from "@/app/admin/login-passwords/actions";
import { PasswordTester } from "@/app/admin/login-passwords/password-tester";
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

it("generates with the chosen rules and shows why some were rejected", async () => {
  vi.mocked(generateLoginPasswords).mockResolvedValue({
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
  const models = { writer: "a/writer", proofreader: "b/proofreader" };
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <PasswordTester modelIds={Object.values(models)} defaultModels={models} />
    </NextIntlClientProvider>,
  );

  const write = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  write("Digits in a number", "2");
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
  expect(generateLoginPasswords).toHaveBeenCalledWith(10, models, {
    wordCount: 3,
    numberCount: 1,
    digits: 2,
    maxLength: 21,
    blockSimple: false,
    specialCharacters: "!?",
    extraInstructions: "Kirjoita eläimistä.",
  });
});
