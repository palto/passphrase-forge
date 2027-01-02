import { describe, expect, it } from "vitest";
import { findMacRuleViolations } from "@/app/passphrase/mac-rule";

describe("findMacRuleViolations", () => {
  it.each(["Leijona näki 5 nuorta", "Karhu ahmi 9 ahventa", "Ab ac 12"])(
    "accepts %s",
    (text) => expect(findMacRuleViolations(text)).toEqual([]),
  );

  it.each([
    ["Kukka", ["kk"]],
    ["Aasi", ["aa"]],
    ["torstai", ["rst"]],
    ["Poni", ["pon"]],
    ["321", ["321"]],
  ])("finds the violation in %s", (text, violations) =>
    expect(findMacRuleViolations(text)).toEqual(violations),
  );

  it("finds letters that meet when spaces and umlauts are removed", () => {
    expect(findMacRuleViolations("Kettu löysi äiti")).toEqual(["tt"]);
    expect(findMacRuleViolations("Karhu uimassa")).toEqual(["uu", "ss"]);
    expect(findMacRuleViolations("leveä aura")).toEqual(["aa"]);
  });
});
