import { WordSource } from "@/app/passphrase/word-source/word-source";
import { ArrayWordSource } from "@/app/passphrase/word-source/array-word-source";
import {
  getPhraseBuilder,
  type GeneratorMode,
  type PhraseBuilder,
} from "@/app/passphrase/phrase-builder";

// Re-export GeneratorMode for external use
export type { GeneratorMode };

export type GeneratorSettings = {
  readonly wordCount: number;
  readonly separator: string;
  readonly digits: number;
  readonly stripUmlauts?: boolean;
  readonly mode?: GeneratorMode;
};

export type PassphraseDetails = {
  readonly passphrase: string;
  readonly parts: string[];
  readonly separator: string;
};

export const defaultGeneratorSettings: GeneratorSettings = {
  wordCount: 3,
  separator: "-",
  digits: 1,
  stripUmlauts: true,
};

export class PasswordGenerator {
  private readonly defaultSettings: GeneratorSettings =
    defaultGeneratorSettings;

  constructor(private readonly wordSource: WordSource) {}

  async getRandomWord(): Promise<string> {
    const totalWords = await this.wordSource.getWordCount();
    const randomId = Math.floor(Math.random() * totalWords);
    return this.wordSource.getWord(randomId);
  }

  async generate(
    generationSettings?: Partial<GeneratorSettings>,
  ): Promise<string> {
    const details = await this.generateDetails(generationSettings);
    return details.passphrase;
  }

  /** Uses the builder for the mode in the settings, unless given another. */
  async generateDetails(
    generationSettings?: Partial<GeneratorSettings>,
    phraseBuilder?: PhraseBuilder,
  ): Promise<PassphraseDetails> {
    const settings = {
      ...this.defaultSettings,
      ...generationSettings,
    };

    // Generate seed parts for the passphrase
    const { stripUmlauts, separator } = settings;
    const parts = await this.generateParts(settings);

    const buildPhrase =
      phraseBuilder ?? getPhraseBuilder(settings.mode || "basic");
    let passphrase = await buildPhrase({ parts, separator });

    // Post-processing
    passphrase = stripUmlauts
      ? PasswordGenerator.stripUmlauts(passphrase)
      : passphrase;

    return {
      parts,
      separator,
      passphrase,
    };
  }

  /** Random words, followed by the digits as one part. */
  async generateParts({
    wordCount,
    digits,
  }: Pick<GeneratorSettings, "wordCount" | "digits">): Promise<string[]> {
    const parts = await Promise.all(
      Array.from({ length: wordCount }, () => this.getRandomWord()),
    );
    if (digits > 0) {
      const numbers = Array.from(
        { length: digits },
        () => Math.floor(Math.random() * 9) + 1,
      );
      parts.push(numbers.join(""));
    }
    return parts;
  }

  async generateMultiple(
    count: number,
    generationSettings?: Partial<GeneratorSettings>,
    phraseBuilder?: PhraseBuilder,
  ): Promise<PassphraseDetails[]> {
    return Promise.all(
      Array.from({ length: count }, () =>
        this.generateDetails(generationSettings, phraseBuilder),
      ),
    );
  }

  static stripUmlauts(text: string) {
    return text
      .replace(/ä/g, "a")
      .replace(/ö/g, "o")
      .replace(/Ä/g, "A")
      .replace(/Ö/g, "O");
  }

  static fromText(text: string) {
    const wordList = text.split("\n").map((password) => password.trim());
    const wordSource = new ArrayWordSource(wordList);
    return new PasswordGenerator(wordSource);
  }
}
