import { PasswordGenerator } from "@/app/passphrase/password-generator";

/**
 * Finds what a managed Mac rejects when simple passwords are blocked: two
 * identical characters in a row, or three consecutive ones such as "rst" or
 * "321". Case and umlauts are ignored, and a space does not separate words, so
 * text that passes can also be written without spaces.
 */
export function findMacRuleViolations(text: string): string[] {
  const chars = PasswordGenerator.stripUmlauts(text)
    .toLowerCase()
    .replaceAll(" ", "");
  const violations: string[] = [];
  for (let i = 1; i < chars.length; i++) {
    const step = chars.charCodeAt(i) - chars.charCodeAt(i - 1);
    if (step === 0) violations.push(chars.slice(i - 1, i + 1));
    const nextStep = chars.charCodeAt(i + 1) - chars.charCodeAt(i);
    if (Math.abs(step) === 1 && nextStep === step) {
      violations.push(chars.slice(i - 1, i + 2));
    }
  }
  return violations;
}
