import { describe, expect, it } from "vitest";
import {
  filterWords,
  parseKotusWords,
  toTypedPassword,
} from "@/app/passphrase/login-passwords";
import { defaultRules } from "@/app/passphrase/login-password-rules";

const words = parseKotusWords(
  [
    "Hakusana\tHomonymia\tSanaluokka\tTaivutustiedot",
    "3D-tulostin\t\tsubstantiivi\t",
    "karhu\t\tsubstantiivi\t1",
    "kukka\t\tsubstantiivi\t9",
    "leijona\t\tsubstantiivi\t10",
    "ostaa\t\tverbi\t53",
  ].join("\n"),
);

describe("filterWords", () => {
  const nouns = { type: "substantiivi", minLength: 3, maxLength: 7 } as const;

  it("filters by word class and length", () => {
    expect(filterWords(words, { ...nouns, macSafe: false })).toEqual([
      "karhu",
      "kukka",
      "leijona",
    ]);
  });

  it("filters by pattern and the Mac rule", () => {
    expect(filterWords(words, { ...nouns, macSafe: true })).toEqual([
      "karhu",
      "leijona",
    ]);
    expect(
      filterWords(words, { ...nouns, macSafe: true, pattern: "^k" }),
    ).toEqual(["karhu"]);
  });
});

describe("toTypedPassword", () => {
  it("leaves out spaces and umlauts", () => {
    expect(toTypedPassword("Leijona näki 5 nuorta", defaultRules)).toBe(
      "Leijonanaki5nuorta",
    );
  });

  it("ends with one of the special characters", () => {
    expect(
      toTypedPassword("Leijona näki 5 nuorta", {
        ...defaultRules,
        specialCharacters: "!?",
      }),
    ).toMatch(/^Leijonanaki5nuorta[!?]$/);
  });
});
