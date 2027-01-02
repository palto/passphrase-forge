import { findMacRuleViolations } from "@/app/passphrase/mac-rule";

export type LoginPasswordRules = {
  readonly wordCount: number;
  readonly numberCount: number;
  /** Digits in each number. */
  readonly digits: number;
  /** Of the typed password, so spaces do not count. No limit when missing. */
  readonly minLength?: number;
  readonly maxLength?: number;
  /** Forbids what `findMacRuleViolations` finds. */
  readonly blockSimple: boolean;
  /** One of these is drawn to the end of each password. Empty for none. */
  readonly specialCharacters: string;
  /** Added to the instructions of the agent. The checks don't know these. */
  readonly extraInstructions: string;
};

export const defaultRules: LoginPasswordRules = {
  wordCount: 3,
  numberCount: 1,
  digits: 1,
  maxLength: 21,
  blockSimple: true,
  specialCharacters: "",
  extraInstructions: "",
};

export type Problem =
  "words" | "numbers" | "capital" | "characters" | "short" | "long" | "simple";

/** The limits of a sentence without spaces and the special character. */
export function getSentenceLimits(rules: LoginPasswordRules) {
  const special = rules.specialCharacters ? 1 : 0;
  return {
    min: (rules.minLength ?? 0) - special,
    max: (rules.maxLength ?? Infinity) - special,
  };
}

/** Checks everything that code can check. The Finnish is up to the model. */
export function findProblems(
  sentence: string,
  numbers: string[],
  rules: LoginPasswordRules,
): Problem[] {
  const parts = sentence.split(" ");
  const length = sentence.replaceAll(" ", "").length;
  const { min, max } = getSentenceLimits(rules);
  const isNumber = (part: string) => /^\d+$/.test(part);
  const used = parts.filter(isNumber);
  const passes: Record<Problem, boolean> = {
    words: parts.length - used.length === rules.wordCount,
    numbers:
      used.sort().join() === [...numbers].sort().join() && !isNumber(parts[0]),
    capital: /^[A-ZÅÄÖ]/.test(sentence),
    characters: parts.every((part) => /^([A-Za-zÅÄÖåäö]+|\d+)$/.test(part)),
    short: length >= min,
    long: length <= max,
    simple: !rules.blockSimple || findMacRuleViolations(sentence).length === 0,
  };
  return (Object.keys(passes) as Problem[]).filter((name) => !passes[name]);
}
