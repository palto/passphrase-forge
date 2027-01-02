#!/usr/bin/env node

import { readFileSync, writeFileSync } from "fs";
import { config } from "dotenv";
import { Command } from "commander";
import {
  parseKotusWords,
  proofread,
  toTypedPassword,
  writeMacPasswords,
} from "@/lib/cli/mac-passwords";

config({ path: ".env.local", quiet: true });

const SENTENCES_PER_AGENT = 10;
const PARALLEL_AGENTS = 5;

new Command()
  .name("mac-passwords")
  .description(
    "Proof of concept: short sentences that a managed Mac accepts as a password",
  )
  .requiredOption(
    "-w, --words <file>",
    "Kotus word list with word classes (nykysuomensanalista2024.txt)",
  )
  .option("-c, --count <number>", "Number of passwords", "20")
  .option("-m, --model <id>", "Model that writes", "anthropic/claude-opus-5.6")
  .option(
    "-p, --proofreader <id>",
    "Model that proofreads",
    "openai/gpt-6.2-sol",
  )
  .option(
    "-o, --output <file>",
    "Also save the sentences in the format of the ready-made list",
  )
  .action(async (options) => {
    const words = parseKotusWords(readFileSync(options.words, "utf8"));
    const count = parseInt(options.count);
    const sentences = new Set<string>();

    while (sentences.size < count) {
      const missing = count - sentences.size;
      const agents = Math.min(
        PARALLEL_AGENTS,
        Math.ceil(missing / SENTENCES_PER_AGENT),
      );
      const batches = await Promise.all(
        Array.from({ length: agents }, async () => {
          const written = await writeMacPasswords(
            words,
            SENTENCES_PER_AGENT,
            options.model,
          );
          const accepted = await proofread(written, options.proofreader);
          const rejected = written.filter((s) => !accepted.includes(s));
          if (rejected.length) {
            console.error(`Rejected: ${rejected.join(", ")}`);
          }
          return accepted;
        }),
      );
      batches.flat().forEach((sentence) => sentences.add(sentence));
      console.error(`${Math.min(sentences.size, count)}/${count}`);
    }

    const result = [...sentences].slice(0, count);
    result.forEach((sentence) =>
      console.log(`${toTypedPassword(sentence)}\t${sentence}`),
    );
    if (options.output) {
      const lines = result.map((sentence) => sentence.replaceAll(" ", "-"));
      writeFileSync(options.output, lines.join("\n") + "\n");
    }
  })
  .parseAsync();
