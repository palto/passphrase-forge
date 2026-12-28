import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { generateSamples } from "@/app/admin/passphrases/actions";
import { PromptTester } from "@/app/admin/passphrases/prompt-tester";
import messages from "@/messages/en.json";

vi.mock("@/app/admin/passphrases/actions", () => ({
  generateSamples: vi.fn(),
}));

beforeEach(() => {
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <PromptTester modelIds={["openai/gpt-4.1", "openai/gpt-6-luna"]} />
    </NextIntlClientProvider>,
  );
});
afterEach(cleanup);

const generate = () =>
  fireEvent.click(screen.getByRole("button", { name: "Generate" }));

it("shows the passphrases with their seeds and failed checks", async () => {
  vi.mocked(generateSamples).mockResolvedValue([
    { seed: ["yö", "5"], passphrase: "Yö-on-5-tuntia" },
    { seed: ["kuu", "3"], passphrase: "kuu-loistaa" },
  ]);
  generate();

  expect(await screen.findByText("1 / 2 pass the checks")).toBeInTheDocument();
  expect(
    screen.getByRole("row", { name: "Yö-on-5-tuntia yö, 5 OK" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("row", {
      name: "kuu-loistaa kuu, 3 Number missing, No capital letter, Not 4–7 words",
    }),
  ).toBeInTheDocument();
  expect(generateSamples).toHaveBeenCalledWith("openai/gpt-6-luna", 10);
});

it("keeps earlier runs for comparing models", async () => {
  vi.mocked(generateSamples).mockResolvedValue([]);
  generate();
  await screen.findByRole("heading", { name: "openai/gpt-6-luna" });

  fireEvent.change(screen.getByLabelText("Model"), {
    target: { value: "openai/gpt-4.1" },
  });
  fireEvent.change(screen.getByLabelText("Passphrases"), {
    target: { value: "3" },
  });
  generate();

  await screen.findByRole("heading", { name: "openai/gpt-4.1" });
  expect(
    screen.getAllByRole("heading").map(({ textContent }) => textContent),
  ).toEqual(["openai/gpt-4.1", "openai/gpt-6-luna"]);
  expect(generateSamples).toHaveBeenLastCalledWith("openai/gpt-4.1", 3);
});
