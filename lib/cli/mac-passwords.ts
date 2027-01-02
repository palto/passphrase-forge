import { randomInt } from "crypto";
import { generateText, isStepCount, Output, tool, ToolLoopAgent } from "ai";
import { gateway } from "@ai-sdk/gateway";
import { z } from "zod";
import { findMacRuleViolations } from "@/app/passphrase/mac-rule";
import { PasswordGenerator } from "@/app/passphrase/password-generator";

const WORDS_PER_SENTENCE = 3;
const MAX_LENGTH = 24;
const MIN_DRAWN_WORDS = 2;

const instructions = `Kirjoitat suomenkielisiä salasanalauseita, jotka kirjoitetaan käsin tietokoneen kirjautumisruutuun. Saat numeroituja rivejä, joissa on lauseen numero. Kirjoita jokaisesta rivistä yksi lause.
- Arvo sanat drawWords-työkalulla. Suodata sillä sopivan mittaisia sanoja ja arvo lisää, kun sanat ovat outoja tai eivät sovi yhteen. Lauseen täytyy perustua vähintään kahteen arvottuun sanaan, jotka ovat siinä samana sanana, mutta saavat taipua. Älä keksi aiheita itse.
- Lauseessa on täsmälleen kolme sanaa ja numero, yhteensä enintään ${MAX_LENGTH} merkkiä, esimerkiksi: Leijona näki 5 nuorta.
- Lause on luonnollista, virheetöntä suomea ja kertoo pienen tapahtuman, jonka näkee heti mielessään. Hassu käy, järjetön ei.
- Jokainen sana on arkinen ja tuttu 14-vuotiaalle.
- Numero on lauseessa sellaisenaan, ei ensimmäisenä. Luvun 2 tai suuremman jälkeen tulee yksikön partitiivi.
- Lauseet ovat keskenään erilaisia. Lause alkaa isolla kirjaimella eikä siinä ole välimerkkejä.
- Kahta samaa kirjainta ei saa olla peräkkäin eikä kolmea aakkosissa peräkkäistä kirjainta kumpaankaan suuntaan. Tarkista ehdokkaat checkSentences-työkalulla ja korjaa, kunnes kaikki kelpaavat.
- Älä kierrä sääntöä kirjoitusvirheellä. Esimerkiksi napata on imperfektissä nappasi ja hukata hukkasi, joten ne eivät käy. Vaihda silloin sana.`;

const proofreadInstructions = `Olet tarkka suomen kielen kielentarkastaja, äidinkieleltäsi suomalainen. Saat numeroituja lyhyitä salasanalauseita. Hyväksy lause vain, jos kaikki nämä pitävät paikkansa:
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
    .describe("vain sanat, jotka perusmuodossa täyttävät merkkisäännöt"),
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

/** Checks everything that code can check. The Finnish is up to the model. */
export function isMacPassword(sentence: string, number: number): boolean {
  const parts = sentence.split(" ");
  return (
    parts.length === WORDS_PER_SENTENCE + 1 &&
    parts.indexOf(String(number)) > 0 &&
    /^[A-ZÅÄÖ]/.test(sentence) &&
    /^[A-Za-zÅÄÖåäö0-9 ]+$/.test(sentence) &&
    sentence.length <= MAX_LENGTH &&
    findMacRuleViolations(sentence).length === 0
  );
}

/**
 * Lets a model draw its own words and write one sentence for each number.
 * Returns only the sentences that pass the checks, so there can be fewer.
 */
export async function writeMacPasswords(
  words: DictionaryWord[],
  count: number,
  modelId: string,
) {
  const numbers = Array.from({ length: count }, () => randomInt(2, 10));
  const drawn = new Set<string>();

  const agent = new ToolLoopAgent({
    model: gateway(modelId),
    instructions,
    stopWhen: isStepCount(15),
    tools: {
      drawWords: tool({
        description:
          "Suodattaa sanakirjan sanat ja arpoo niistä. Palauttaa suodatetun joukon koon ja arvotut sanat perusmuodossa.",
        inputSchema: wordFilterSchema.extend({ count: z.number().max(60) }),
        execute: async ({ count, ...filter }) => {
          const pool = filterWords(words, filter);
          const picked = pool.length
            ? Array.from({ length: count }, () => pool[randomInt(pool.length)])
            : [];
          picked.forEach((word) => drawn.add(word));
          return { poolSize: pool.length, words: picked };
        },
      }),
      checkSentences: tool({
        description:
          "Tarkistaa merkkisäännöt. Palauttaa jokaisesta lauseesta kielletyt kohdat; tyhjä lista tarkoittaa, että lause kelpaa.",
        inputSchema: z.object({ sentences: z.array(z.string()) }),
        execute: async ({ sentences }) =>
          sentences.map((sentence) => ({
            sentence,
            violations: findMacRuleViolations(sentence),
          })),
      }),
    },
    output: Output.object({
      schema: z.object({
        sentences: z.array(
          z.object({
            row: z.number(),
            sentence: z.string(),
            drawnWords: z
              .array(z.string())
              .describe(
                "lauseen arvotut sanat siinä muodossa kuin ne arvottiin",
              ),
          }),
        ),
      }),
    }),
  });

  const { output } = await agent.generate({
    prompt: numbers.map((number, i) => `${i + 1}. ${number}`).join("\n"),
  });

  return output.sentences
    .filter(
      ({ row, sentence, drawnWords }) =>
        isMacPassword(sentence, numbers[row - 1]) &&
        new Set(drawnWords.filter((word) => drawn.has(word))).size >=
          MIN_DRAWN_WORDS,
    )
    .map(({ sentence }) => sentence);
}

/**
 * Has another model read the sentences without seeing how they were made, and
 * returns the ones that it accepts.
 */
export async function proofread(
  sentences: string[],
  modelId: string,
): Promise<string[]> {
  const { output } = await generateText({
    model: gateway(modelId),
    instructions: proofreadInstructions,
    prompt: sentences.map((sentence, i) => `${i + 1}. ${sentence}`).join("\n"),
    output: Output.object({
      schema: z.object({
        verdicts: z.array(
          z.object({
            row: z.number(),
            comment: z.string().describe("enintään 10 sanaa"),
            accepted: z.boolean(),
          }),
        ),
      }),
    }),
  });
  const accepted = new Set(
    output.verdicts.filter((v) => v.accepted).map((v) => v.row),
  );
  return sentences.filter((_, i) => accepted.has(i + 1));
}

/** The password as it is typed: umlauts removed and the words together. */
export function toTypedPassword(sentence: string): string {
  return PasswordGenerator.stripUmlauts(sentence).replaceAll(" ", "");
}
