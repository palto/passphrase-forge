/**
 * Simple AI Quality Tests
 * Tests AI responses with clear pass/fail for each quality metric
 */

import { describe, it, expect } from "vitest";
import { createGateway } from "@ai-sdk/gateway";
import { aiEnhance } from "../../ai/core";
import {
  checkPassphrase,
  countWords,
  MAX_WORD_COUNT,
  MIN_WORD_COUNT,
} from "../../ai/checks";
import { PassphraseDetails } from "../../password-generator";

// Test constants
const PARALLEL_GENERATIONS = 5;
const TEST_TIMEOUT_MS = 30000;

// Create gateway model for testing
const gateway = createGateway({
  // OIDC authentication is automatic on Vercel deployments
  // Locally, authentication is handled via vercel env pull
});
const model = gateway("openai/gpt-6-luna");

// Skip all AI tests if not explicitly enabled
const skipAITests = process.env.RUN_AI_TESTS !== "true";

// Test input cases
const testCases = [
  {
    name: "Simple Finnish words with single digit",
    originalWords: ["kissa", "koira"],
    originalNumbers: "5",
    expectedSeparator: "-",
  },
  {
    name: "Complex compound words with digit 1",
    originalWords: ["Sorainen", "Rohkeasti", "Guru"],
    originalNumbers: "143",
    expectedSeparator: "-",
  },
  {
    name: "Long compound words with digit 2",
    originalWords: ["Kertamaksulaina", "Paraatiovi", "Pienkerrostalo"],
    originalNumbers: "29",
    expectedSeparator: "-",
  },
  {
    name: "Mixed complex words with digit 9",
    originalWords: ["Federatiivinen", "Katukaytava", "Piirustus"],
    originalNumbers: "943",
    expectedSeparator: "-",
  },
  {
    name: "Abstract concepts with digit 2",
    originalWords: ["Tuntuvasti", "Rahavirta", "Rivinen"],
    originalNumbers: "87",
    expectedSeparator: "-",
  },
];

describe("AI Quality Tests", () => {
  describe.skipIf(skipAITests)("Multiple Input Tests", () => {
    testCases.forEach((testCase, index) => {
      it(
        `should generate 5 AI passwords for test case ${index + 1}: ${testCase.name}`,
        { timeout: TEST_TIMEOUT_MS },
        async () => {
          // Arrange
          const parts = [...testCase.originalWords, testCase.originalNumbers];
          const mockDetails: PassphraseDetails = {
            parts,
            separator: testCase.expectedSeparator,
            passphrase: parts.join(testCase.expectedSeparator),
          };

          console.log(
            `\nTest Case ${index + 1}: ${testCase.originalWords.join(" ")} + ${testCase.originalNumbers}\n`,
          );

          // Act
          const promises = Array.from({ length: PARALLEL_GENERATIONS }, () =>
            aiEnhance(mockDetails, model),
          );

          const results = await Promise.all(promises);

          // Display all generated passphrases
          results.forEach((result, i) => {
            console.log(`${i + 1}. ${result.passphrase}`);
          });

          // Assert
          results.forEach((result) => {
            const aiResponse = result.passphrase;
            const checks = checkPassphrase(
              aiResponse,
              testCase.originalNumbers,
            );

            expect
              .soft(
                checks.number,
                `Passphrase "${aiResponse}" should contain digit "${testCase.originalNumbers}"`,
              )
              .toBe(true);
            expect
              .soft(
                checks.capital,
                `Passphrase "${aiResponse}" should have capitalization`,
              )
              .toBe(true);
            expect
              .soft(
                checks.length,
                `Passphrase "${aiResponse}" should have ${MIN_WORD_COUNT}-${MAX_WORD_COUNT} words, got ${countWords(aiResponse)}`,
              )
              .toBe(true);
          });

          // Should have generated exactly 5 passphrases
          expect(results.length).toBe(PARALLEL_GENERATIONS);
        },
      );
    });
  });
});
