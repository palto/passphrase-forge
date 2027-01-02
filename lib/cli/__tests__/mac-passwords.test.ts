import { describe, expect, it } from "vitest";
import {
  filterWords,
  isMacPassword,
  parseKotusWords,
  toTypedPassword,
} from "@/lib/cli/mac-passwords";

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

describe("isMacPassword", () => {
  it("accepts three words and the number", () => {
    expect(isMacPassword("Leijona näki 5 nuorta", 5)).toBe(true);
  });

  it.each([
    ["the wrong number", "Leijona näki 6 nuorta"],
    ["the number first", "5 Leijona näki nuorta"],
    ["a missing capital", "leijona näki 5 nuorta"],
    ["too few words", "Leijona näki 5"],
    ["double letters", "Kettu näki 5 nuorta"],
    ["too many characters", "Leijonankesyt näki 5 norsua"],
    ["punctuation", "Leijona näki 5 nuorta."],
  ])("rejects %s", (_, sentence) => {
    expect(isMacPassword(sentence, 5)).toBe(false);
  });
});

it("writes the password without spaces and umlauts", () => {
  expect(toTypedPassword("Leijona näki 5 nuorta")).toBe("Leijonanaki5nuorta");
});
