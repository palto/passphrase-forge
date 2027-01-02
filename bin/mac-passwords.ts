#!/usr/bin/env node

import { writeFileSync } from "fs";
import { config } from "dotenv";
import { Command } from "commander";
import { defaultRules } from "@/app/passphrase/login-password-rules";
import {
  createLoginPasswords,
  DEFAULT_PROOFREADER,
  DEFAULT_WRITER,
} from "@/app/passphrase/login-passwords";

config({ path: ".env.local", quiet: true });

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
    const count = parseInt(options.count);
    // By sentence, so that none is there twice
    const accepted = new Map<string, string>();

    while (accepted.size < count) {
      const { passwords } = await createLoginPasswords(
        count - accepted.size,
        { writer: options.model, proofreader: options.proofreader },
        defaultRules,
      );
      for (const { sentence, password, problems, verdict } of passwords) {
        if (verdict?.accepted) accepted.set(sentence, password);
        else {
          const reason = verdict?.comment ?? problems.join(", ");
          console.error(`Rejected: ${sentence} (${reason})`);
        }
      }
      console.error(`${accepted.size}/${count}`);
    }

    const result = [...accepted];
    result.forEach(([sentence, password]) =>
      console.log(`${password}\t${sentence}`),
    );
    if (options.output) {
      const lines = result.map(([sentence]) => sentence.replaceAll(" ", "-"));
      writeFileSync(options.output, lines.join("\n") + "\n");
    }
  })
  .parseAsync();
