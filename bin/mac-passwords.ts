#!/usr/bin/env node

import { writeFileSync } from "fs";
import { config } from "dotenv";
import { Command } from "commander";
import { defaultRules } from "@/app/passphrase/login-password-rules";
import {
  createLoginPasswords,
  DEFAULT_PROOFREADER,
  DEFAULT_WRITER,
  readKotusWords,
} from "@/app/passphrase/login-passwords";

config({ path: ".env.local", quiet: true });

const SENTENCES_PER_AGENT = 10;
const PARALLEL_AGENTS = 5;

new Command()
  .name("mac-passwords")
  .description(
    "Proof of concept: short sentences that a managed Mac accepts as a password",
  )
  .option("-c, --count <number>", "Number of passwords", "20")
  .option("-m, --model <id>", "Model that writes", DEFAULT_WRITER)
  .option(
    "-p, --proofreader <id>",
    "Model that proofreads",
    DEFAULT_PROOFREADER,
  )
  .option(
    "-o, --output <file>",
    "Also save the sentences in the format of the ready-made list",
  )
  .action(async (options) => {
    const words = await readKotusWords();
    const count = parseInt(options.count);
    // By sentence, so that none is there twice
    const accepted = new Map<string, string>();

    while (accepted.size < count) {
      const missing = count - accepted.size;
      const agents = Math.min(
        PARALLEL_AGENTS,
        Math.ceil(missing / SENTENCES_PER_AGENT),
      );
      const batches = await Promise.all(
        Array.from({ length: agents }, async () => {
          const { passwords } = await createLoginPasswords(
            words,
            SENTENCES_PER_AGENT,
            { writer: options.model, proofreader: options.proofreader },
            defaultRules,
          );
          return passwords;
        }),
      );
      for (const { sentence, password, problems, verdict } of batches.flat()) {
        if (verdict?.accepted) accepted.set(sentence, password);
        else {
          const reason = verdict?.comment ?? problems.join(", ");
          console.error(`Rejected: ${sentence} (${reason})`);
        }
      }
      console.error(`${Math.min(accepted.size, count)}/${count}`);
    }

    const result = [...accepted].slice(0, count);
    result.forEach(([sentence, password]) =>
      console.log(`${password}\t${sentence}`),
    );
    if (options.output) {
      const lines = result.map(([sentence]) => sentence.replaceAll(" ", "-"));
      writeFileSync(options.output, lines.join("\n") + "\n");
    }
  })
  .parseAsync();
