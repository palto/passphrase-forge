import { expect, it } from "vitest";
import {
  defaultRules,
  findProblems,
} from "@/app/passphrase/login-password-rules";

it("accepts three words and the number", () => {
  expect(findProblems("Leijona näki 5 nuorta", ["5"], defaultRules)).toEqual(
    [],
  );
});

it.each([
  ["numbers", "Leijona näki 6 nuorta"],
  ["numbers", "Leijona näki nuorta"],
  ["numbers", "5 Leijona näki nuorta"],
  ["capital", "leijona näki 5 nuorta"],
  ["words", "Leijona näki 5"],
  ["simple", "Kettu näki 5 nuorta"],
  ["long", "Leijonankesyt näki 5 norsua"],
  ["characters", "Leijona näki 5 nuorta."],
])("finds the problem %s in %s", (problem, sentence) => {
  expect(findProblems(sentence, ["5"], defaultRules)).toContain(problem);
});

it("follows changed rules", () => {
  const rules = {
    ...defaultRules,
    wordCount: 4,
    numberCount: 2,
    digits: 2,
    maxLength: 22,
    blockSimple: false,
  };
  const sentence = "Kettu osti 12 kalaa 11 markalla";
  expect(findProblems(sentence, ["11", "12"], rules)).toEqual(["long"]);
  expect(
    findProblems(sentence, ["11", "12"], { ...rules, maxLength: 26 }),
  ).toEqual([]);
  // The special character takes one
  expect(
    findProblems(sentence, ["11", "12"], {
      ...rules,
      maxLength: 26,
      specialCharacters: "!",
    }),
  ).toEqual(["long"]);
});

it("checks the length only when there are limits", () => {
  const check = (rules: object) =>
    findProblems("Leijona näki 5 nuorta", ["5"], { ...defaultRules, ...rules });

  // The sentence has 18 characters without spaces
  expect(check({ minLength: 19 })).toEqual(["short"]);
  expect(check({ minLength: 18, maxLength: 18 })).toEqual([]);
  expect(check({ minLength: 19, specialCharacters: "!" })).toEqual([]);
  expect(check({ maxLength: 17 })).toEqual(["long"]);
  expect(check({ maxLength: undefined })).toEqual([]);
});
