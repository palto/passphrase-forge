import { randomInt } from "crypto";
import { readFile } from "fs/promises";
import path from "path";
import {
  isStepCount,
  Output,
  streamText,
  tool,
  ToolLoopAgent,
  type ProviderMetadata,
  type TextStreamPart,
  type ToolSet,
} from "ai";
import { gateway } from "@ai-sdk/gateway";
import { z } from "zod";
import {
  findProblems,
  getSentenceLimits,
  type LoginPasswordRules,
  type Problem,
} from "@/app/passphrase/login-password-rules";
import { findMacRuleViolations } from "@/app/passphrase/mac-rule";
import { PasswordGenerator } from "@/app/passphrase/password-generator";

export const DEFAULT_WRITER = "openai/gpt-6-luna-fast";
export const DEFAULT_PROOFREADER = "openai/gpt-6.1-terra";

const MIN_DRAWN_WORDS = 2;

/** The gateway's limit on open calls is shared with the live site. */
const MAX_PARALLEL_AGENTS = 10;

function getInstructions(rules: LoginPasswordRules) {
  const { wordCount, numberCount, blockSimple, extraInstructions } = rules;
  const { min, max } = getSentenceLimits(rules);
  const limits = [
    ...(rules.minLength ? [`vähintään ${min}`] : []),
    ...(rules.maxLength ? [`enintään ${max}`] : []),
  ].join(" ja ");
  const length = limits && `, yhteensä ${limits} merkkiä ilman välilyöntejä`;
  const isDefault = wordCount === 3 && numberCount === 1;
  return [
    `Kirjoitat yhden suomenkielisen salasanalauseen, joka kirjoitetaan käsin tietokoneen kirjautumisruutuun. Saat lauseen ${numberCount === 1 ? "numeron" : "numerot"}.`,
    `Arvo sanat drawWords-työkalulla. Suodata sillä sopivan mittaisia sanoja ja arvo lisää, kun sanat ovat outoja tai eivät sovi yhteen. Lauseen täytyy perustua vähintään kahteen arvottuun sanaan, jotka ovat siinä samana sanana, mutta saavat taipua. Älä keksi aiheita itse.`,
    `Lauseessa on täsmälleen ${wordCount} sanaa ja ${numberCount === 1 ? "annettu numero" : `annetut ${numberCount} numeroa`}${length}${isDefault ? ", esimerkiksi: Leijona näki 5 nuorta" : ""}.`,
    `Lause on luonnollista, virheetöntä suomea ja kertoo pienen tapahtuman, jonka näkee heti mielessään. Hassu käy, järjetön ei.`,
    `Jokainen sana on arkinen ja tuttu 14-vuotiaalle.`,
    `${numberCount === 1 ? "Numero on" : "Jokainen numero on"} lauseessa sellaisenaan, ei ensimmäisenä. Luvun 2 tai suuremman jälkeen tulee yksikön partitiivi.`,
    `Lause alkaa isolla kirjaimella eikä siinä ole välimerkkejä.`,
    ...(blockSimple
      ? [
          `Kahta samaa kirjainta ei saa olla peräkkäin eikä kolmea aakkosissa peräkkäistä kirjainta kumpaankaan suuntaan.`,
          `Älä kierrä sääntöä kirjoitusvirheellä. Esimerkiksi napata on imperfektissä nappasi ja hukata hukkasi, joten ne eivät käy. Vaihda silloin sana.`,
        ]
      : []),
    `Tarkista ehdokkaat checkSentences-työkalulla ja korjaa, kunnes jokin kelpaa. Vastaa parhaalla kelvollisella.`,
    ...(extraInstructions ? [extraInstructions] : []),
  ].join("\n- ");
}

const proofreadInstructions = `Olet tarkka suomen kielen kielentarkastaja, äidinkieleltäsi suomalainen. Saat lyhyen salasanalauseen. Hyväksy lause vain, jos kaikki nämä pitävät paikkansa:
- Jokainen sana on olemassa ja oikein kirjoitettu ja taivutettu. Tarkista verbien imperfektit ja astevaihtelu erityisen huolellisesti: napasi, hukasi ja käteli ovat virheitä, oikein on nappasi, hukkasi ja kätteli.
- Lauseella on ymmärrettävä merkitys, ja tilanteen voi kuvitella. Hassu tilanne käy.
- Tavallinen 14-vuotias tuntee jokaisen sanan.
Puuttuvat välimerkit eivät ole virhe. Jos epäröit, hylkää lause.`;

const wordTypes = ["substantiivi", "verbi", "adjektiivi"] as const;

export type DictionaryWord = { word: string; types: string[] };

/** Reads the tab-separated file of Kotus: word, homonym, word class, inflection. */
export function parseKotusWords(text: string): DictionaryWord[] {
  return text
    .split("\n")
    .map((line) => line.split("\t"))
    .filter(([word]) => /^[a-zåäö]+$/.test(word))
    .map(([word, , types = ""]) => ({ word, types: types.split(/[,;]\s*/) }));
}

/** The unmodified file of Kotus, because the site's list has no word classes. */
async function readKotusWords(): Promise<DictionaryWord[]> {
  const file = path.join(
    process.cwd(),
    "word-list/nykysuomensanalista2024.txt",
  );
  return parseKotusWords(await readFile(file, "utf8"));
}

const wordFilterSchema = z.object({
  type: z.enum(wordTypes),
  minLength: z.number(),
  maxLength: z.number(),
  pattern: z
    .string()
    .optional()
    .describe("JavaScriptin säännöllinen lauseke, johon sanan täytyy sopia"),
  macSafe: z
    .boolean()
    .optional()
    .describe(
      "vain sanat, jotka perusmuodossa eivät sisällä kahta samaa merkkiä peräkkäin tai kolmea aakkosissa peräkkäistä",
    ),
});

export function filterWords(
  words: DictionaryWord[],
  filter: z.infer<typeof wordFilterSchema>,
): string[] {
  const pattern = filter.pattern ? new RegExp(filter.pattern) : undefined;
  return words
    .filter(
      ({ word, types }) =>
        types.includes(filter.type) &&
        word.length >= filter.minLength &&
        word.length <= filter.maxLength &&
        (!pattern || pattern.test(word)) &&
        (!filter.macSafe || findMacRuleViolations(word).length === 0),
    )
    .map(({ word }) => word);
}

/** What happens while the passwords are being made. */
export type Progress =
  /** A piece of text that continues the previous piece. */
  | { readonly type: "thinking"; readonly text: string }
  | {
      readonly type: "draw";
      readonly filter: z.infer<typeof wordFilterSchema>;
      readonly poolSize: number;
      readonly words: string[];
    }
  | { readonly type: "check"; readonly drafts: Draft[] }
  | { readonly type: "proofread" };

type OnProgress = (progress: Progress) => void;

/**
 * Asks for a summary of the thinking, which these providers leave out by
 * default. Claude 4.6 and older don't leave it out, and not all of them accept
 * the setting.
 */
function getThinkingOptions(modelId: string) {
  return {
    openai: { reasoningSummary: "auto" },
    ...(!/claude-\w+-4(\.[0-6])?$/.test(modelId) && {
      anthropic: { thinking: { type: "adaptive", display: "summarized" } },
    }),
  };
}

/** Reads the whole stream, so that the results of the call are ready. */
async function reportThinking<TOOLS extends ToolSet>(
  stream: AsyncIterable<TextStreamPart<TOOLS>>,
  onProgress: OnProgress,
) {
  for await (const part of stream) {
    if (part.type === "error") throw part.error;
    if (part.type === "reasoning-delta" && part.text) {
      onProgress({ type: "thinking", text: part.text });
    }
    if (part.type === "reasoning-end") {
      onProgress({ type: "thinking", text: "\n\n" });
    }
  }
}

export type Draft = {
  readonly sentence: string;
  /** Empty when the sentence passes. */
  readonly problems: (Problem | "drawn")[];
};

/** Lets a model draw its own words and write one sentence from them. */
async function writeSentence(
  words: DictionaryWord[],
  modelId: string,
  rules: LoginPasswordRules,
  onProgress: OnProgress,
): Promise<{ draft: Draft; cost: number }> {
  const numbers = Array.from({ length: rules.numberCount }, () =>
    drawNumber(rules),
  );
  const drawn = new Set<string>();

  const agent = new ToolLoopAgent({
    model: gateway(modelId),
    instructions: getInstructions(rules),
    providerOptions: getThinkingOptions(modelId),
    stopWhen: isStepCount(15),
    tools: {
      drawWords: tool({
        description:
          "Suodattaa sanakirjan sanat ja arpoo niistä. Palauttaa suodatetun joukon koon ja arvotut sanat perusmuodossa.",
        // Models avoid doubles even when allowed, if they see the filter
        inputSchema: wordFilterSchema
          .omit(rules.blockSimple ? {} : { macSafe: true })
          .extend({ count: z.number().max(60) }),
        execute: async ({ count, ...filter }) => {
          const pool = filterWords(words, filter);
          const picked = pool.length
            ? Array.from({ length: count }, () => pool[randomInt(pool.length)])
            : [];
          picked.forEach((word) => drawn.add(word));
          const result = { poolSize: pool.length, words: picked };
          onProgress({ type: "draw", filter, ...result });
          return result;
        },
      }),
      checkSentences: tool({
        description:
          "Tarkistaa lauseet. Palauttaa jokaisesta rikotut säännöt (words: sanojen määrä, numbers: numerot, capital: iso alkukirjain, characters: kielletty merkki, short: liian lyhyt, long: liian pitkä, simple: peräkkäiset merkit) ja kielletyt peräkkäiset merkit. Lause kelpaa, kun problems on tyhjä.",
        inputSchema: z.object({
          sentences: z.array(z.string()),
        }),
        execute: async ({ sentences }) => {
          const drafts = sentences.map((sentence) => ({
            sentence,
            problems: findProblems(sentence, numbers, rules),
            violations: rules.blockSimple
              ? findMacRuleViolations(sentence)
              : [],
          }));
          onProgress({ type: "check", drafts });
          return drafts;
        },
      }),
    },
    output: Output.object({
      schema: z.object({
        sentence: z.string(),
        drawnWords: z
          .array(z.string())
          .describe("lauseen arvotut sanat siinä muodossa kuin ne arvottiin"),
      }),
    }),
  });

  const result = await agent.stream({ prompt: numbers.join(", ") });
  await reportThinking(result.stream, onProgress);
  const { sentence, drawnWords } = await result.output;

  const used = new Set(drawnWords.filter((word) => drawn.has(word)));
  return {
    cost: getCost(await result.steps),
    draft: {
      sentence,
      problems: [
        ...findProblems(sentence, numbers, rules),
        ...(used.size < MIN_DRAWN_WORDS ? (["drawn"] as const) : []),
      ],
    },
  };
}

/** Starts from 2, because 1 takes another form of the next word. */
function drawNumber(rules: LoginPasswordRules): string {
  const min = rules.digits === 1 ? 2 : 10 ** (rules.digits - 1);
  let number: string;
  do {
    number = String(randomInt(min, 10 ** rules.digits));
  } while (rules.blockSimple && findMacRuleViolations(number).length > 0);
  return number;
}

/** In US dollars. */
function getCost(steps: { providerMetadata?: ProviderMetadata }[]): number {
  return steps.reduce(
    (sum, { providerMetadata }) =>
      sum + Number(providerMetadata?.gateway?.cost ?? 0),
    0,
  );
}

export type Verdict = { readonly accepted: boolean; readonly comment: string };

/** Has another model read the sentence without seeing how it was made. */
async function proofread(
  sentence: string,
  modelId: string,
  onProgress: OnProgress,
): Promise<{ verdict: Verdict; cost: number }> {
  onProgress({ type: "proofread" });
  const result = streamText({
    model: gateway(modelId),
    providerOptions: getThinkingOptions(modelId),
    instructions: proofreadInstructions,
    prompt: sentence,
    output: Output.object({
      schema: z.object({
        comment: z.string().describe("enintään 10 sanaa"),
        accepted: z.boolean(),
      }),
    }),
  });
  await reportThinking(result.stream, onProgress);
  return { verdict: await result.output, cost: getCost(await result.steps) };
}

type Models = { writer: string; proofreader?: string };

export type LoginPassword = Draft & {
  /** As it is typed: without umlauts and spaces. */
  readonly password: string;
  /** Missing when the sentence has problems or there is no proofreader. */
  readonly verdict?: Verdict;
};

/** One agent writes the sentence and another model can proofread it. */
async function createLoginPassword(
  words: DictionaryWord[],
  models: Models,
  rules: LoginPasswordRules,
  onProgress: OnProgress,
): Promise<{ password: LoginPassword; cost: number }> {
  const { draft, cost } = await writeSentence(
    words,
    models.writer,
    rules,
    onProgress,
  );
  const proof =
    models.proofreader && draft.problems.length === 0
      ? await proofread(draft.sentence, models.proofreader, onProgress)
      : undefined;
  return {
    cost: cost + (proof?.cost ?? 0),
    password: {
      ...draft,
      password: toTypedPassword(draft.sentence, rules),
      verdict: proof?.verdict,
    },
  };
}

/** Each password has an agent of its own, so that they don't share words. */
export async function createLoginPasswords(
  count: number,
  models: Models,
  rules: LoginPasswordRules,
  onProgress: (agent: number, progress: Progress) => void = () => {},
): Promise<{ passwords: LoginPassword[]; cost: number }> {
  const words = await readKotusWords();
  const passwords: LoginPassword[] = [];
  let cost = 0;
  let next = 0;
  await Promise.all(
    Array.from({ length: MAX_PARALLEL_AGENTS }, async () => {
      while (next < count) {
        const agent = next++;
        const created = await createLoginPassword(
          words,
          models,
          rules,
          (progress) => onProgress(agent, progress),
        );
        passwords[agent] = created.password;
        cost += created.cost;
      }
    }),
  );
  return { passwords, cost };
}

export function toTypedPassword(
  sentence: string,
  { specialCharacters }: LoginPasswordRules,
): string {
  const typed = PasswordGenerator.stripUmlauts(sentence).replaceAll(" ", "");
  return specialCharacters
    ? typed + specialCharacters[randomInt(specialCharacters.length)]
    : typed;
}
