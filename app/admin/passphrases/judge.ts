import { generateObject } from "ai";
import { gateway } from "@ai-sdk/gateway";
import { z } from "zod";

const JUDGE_MODEL = "anthropic/claude-opus-5.6";

const judgePrompt = `Olet tarkka suomen kielen kielentarkastaja, äidinkieleltäsi suomalainen. Saat numeroituja lyhyitä salalauseiksi tarkoitettuja lauseita ja sanat, joista kukin on tehty. Arvioi jokaisesta lauseesta erikseen neljä asiaa toisistaan riippumatta:
- grammar: lause on kieliopillisesti virheetön: sijamuodot, kongruenssi, luvun jälkeinen muoto, sanajärjestys, oikeinkirjoitus ja olemassa olevat sanat. Puuttuvat välimerkit eivät ole virhe.
- sense: lauseella on ymmärrettävä merkitys, ja tilanteen voi kuvitella. Hassu tai epätodennäköinen tilanne on hyväksyttävä, mutta sanojen yhdistelmä, joka ei tarkoita mitään, ei ole.
- easy: tavallinen 14-vuotias suomalainen ymmärtää lauseen jokaisen sanan.
- related: montako annetuista sanoista (ei numeroa) tunnistaa lauseesta sellaisenaan, synonyymina tai selvänä aiheena.
Ole tiukka. Jos epäröit, arvo on false.`;

const verdictSchema = z.object({
  id: z.number(),
  comment: z.string().describe("enintään 10 sanaa"),
  grammar: z.boolean(),
  sense: z.boolean(),
  easy: z.boolean(),
  related: z.number(),
});

export type Verdict = z.infer<typeof verdictSchema>;

/** Judges each passphrase without telling the judge which prompt wrote it. */
export async function judge(
  passphrases: { seed: string[]; passphrase: string }[],
): Promise<Verdict[]> {
  const { object } = await generateObject({
    model: gateway(JUDGE_MODEL),
    system: judgePrompt,
    prompt: passphrases
      .map(({ seed, passphrase }, index) => {
        const words = seed.slice(0, -1).join(", ");
        const sentence = passphrase.replaceAll("-", " ");
        return `${index + 1}. Lause: ${sentence}\n   Sanat: ${words}; numero ${seed.at(-1)}`;
      })
      .join("\n"),
    schema: z.object({ verdicts: z.array(verdictSchema) }),
  });
  return object.verdicts.sort((a, b) => a.id - b.id);
}
