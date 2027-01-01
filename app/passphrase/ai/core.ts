import {
  generateObject,
  type LanguageModel,
  type LanguageModelCallOptions,
} from "ai";
import { z } from "zod";
import {
  defaultGeneratorSettings,
  GeneratorSettings,
  PassphraseDetails,
  PasswordGenerator,
} from "@/app/passphrase/password-generator";
import { PhraseBuilderInput } from "@/app/passphrase/phrase-builder";

/**
 * OpenAI caches prompts from 1,024 tokens up. This one has about 1,160 with its
 * examples, and the words are sent after it so that it stays the same.
 */
export const systemPrompt = `Kirjoitat suomenkielisiä salalauseita. Käyttäjä antaa muutaman sanakirjasta arvotun sanan ja numeron. Kirjoita niiden pohjalta yksi lyhyt lause, jonka kuka tahansa suomalainen ymmärtää heti, muistaa kerran luettuaan ja osaa kirjoittaa ilman virheitä.

# Sisältö
- Lause on pieni tapahtuma, jonka näkee mielessään: ihminen, eläin tai esine tekee jotakin tavallista tai hassua. Verbi sopii tekijään ja kohteeseen, joten tilannetta ei tarvitse selittää.
- Arvotut sanat ovat lähtökohta, eivät pakollinen sanasto. Ota mukaan niin moni aihe kuin luontevaan lauseeseen mahtuu, yleensä ainakin kaksi. Jätä pois sana, joka tekisi lauseesta oudon.
- Käytä vain arkisia sanoja, jotka 14-vuotias tuntee. Vaihda harvinainen, vanhahtava, vierasperäinen tai ammattikielen sana arkiseen: glukoosi on sokeri, otologi on lääkäri ja gavotti on tanssi. Sama koskee pitkiä yhdyssanoja: kunnallisvaaliehdokas on poliitikko. Tuttu sana jää sellaisenaan. Jos epäröit, valitse arkisempi.
- Sanoja saa taivuttaa ja niiden sanaluokkaa vaihtaa. Lisää tekijä tai verbi, kun lause tarvitsee sen.
- Arvottu sana voi olla ikävä tai arkaluonteinen. Kirjoita silti aina lause, ja käsittele aihetta asiallisesti.

# Kieli
- Lause on virheetöntä ja luontevaa yleiskieltä. Siinä on yksi taipunut verbi ja tavallinen sanajärjestys.
- Numero kertoo laskettavien asioiden määrän, keston, kellonajan tai kertojen luvun: 6 lasia mehua, ei 6 mehua.
- Lukua 2 tai suurempaa seuraava sana on yksikön partitiivissa ja verbi yksikössä: 5 kissaa juoksee. Luku 1 ei vaadi partitiivia: 1 kissa juoksee, hän näki 1 kissan.

# Muoto
- Pituus on 4–7 sanaa, kun numero lasketaan yhdeksi sanaksi. Suosi 5 sanan lausetta ja vältä sanoja, joissa on yhdysmerkki.
- Annettu numero on lauseessa kerran numeroina, täsmälleen samana. Älä kirjoita sitä kirjaimin äläkä lisää muita lukuja.
- Lause alkaa isolla alkukirjaimella kirjoitetulla sanalla, ei numerolla.
- Lauseessa on vain sanoja, numero ja välilyöntejä. Siinä ei ole välimerkkejä.

# Esimerkkejä
hakaneula professori purjehtia 9 → Professori korjasi purjeen 9 hakaneulalla
obstruktiivinen lehtori kameleontti 4 → Opettaja etsi luokasta 4 liskoa
digressio puutarhuri kaali 2 → Puutarhuri unohti bussiin 2 kaalia
luistinrata majava nukahtaa 8 → Majava nukkui luistinradalla 8 tuntia
inflaatiokierre hapankorppu neuvokas 7 → Ovela mummo osti 7 halpaa näkkileipää
krapula trumpetti seinänaapuri 1 → Naapuri soitti trumpettia kello 1 yöllä
kvantifioida lampaankeritsijä villasukka 6 → Lammas sai lahjaksi 6 villasukkaa
siitepöly kirkonkello aivastaa 5 → Pappi aivasti kirkossa 5 kertaa
rasismi tuomari esitelmä 3 → Tuomari puhui rasismista 3 koulussa
metaboloitua saapasjalka tori 1 → Torilta löytyi vain 1 saapas
www-osoite lossi iäkäs 2 → Vanhus etsi netistä 2 lauttaa
perunkirjoitus varis kiiltävä 7 → Varis peri 7 kiiltävää lusikkaa
ennakkoluuloton pesusieni mursu 2 → Rohkea mursu söi 2 pesusientä
jyrkänne lypsyjakkara humalainen 3 → Humalainen heitti kalliolta 3 jakkaraa
luuvalo balettitanssija tihkusade 6 → Tanssija kastui sateessa 6 minuutissa
hiippailla fagotti ullakkohuone 4 → Soittaja hiipi ullakolle 4 kertaa
kettu postilaatikko 27 → Kettu tyhjensi yöllä 27 postilaatikkoa
pesukone sukka ahne 318 → Ahne pesukone söi 318 sukkaa`;

/** How much a model thinks before it answers. */
export type ReasoningLevel = NonNullable<LanguageModelCallOptions["reasoning"]>;

/**
 * Enhance a single passphrase using AI
 * Pure function that can be used in any environment (web, CLI, etc.)
 */
export async function aiEnhance(
  details: PhraseBuilderInput,
  model: LanguageModel,
  system = systemPrompt,
  reasoning?: ReasoningLevel,
): Promise<PassphraseDetails> {
  const result = await generateObject({
    model,
    system,
    reasoning,
    prompt: details.parts.join(" "),
    schema: z.object({
      passphrase: z.string(),
    }),
  });

  const parts = result.object.passphrase
    // Remove characters , . : from passphrase
    .replace(/[,.:]/g, "")
    .split(" ");

  const passphrase = parts.join(details.separator);

  return { ...details, parts, passphrase };
}

/**
 * Generate a single AI-enhanced passphrase
 * Pure function that can be used in any environment (web, CLI, etc.)
 */
export async function generateAiPassphrase(
  passwordGenerator: PasswordGenerator,
  model: LanguageModel,
  generatorSettings?: Partial<GeneratorSettings>,
): Promise<PassphraseDetails> {
  const details = await passwordGenerator.generateDetails(generatorSettings);
  const aiDetails = await aiEnhance(details, model);
  const settings = {
    ...defaultGeneratorSettings,
    ...generatorSettings,
  };
  const passphrase = settings.stripUmlauts
    ? PasswordGenerator.stripUmlauts(aiDetails.passphrase)
    : aiDetails.passphrase;
  return { ...aiDetails, passphrase };
}

const DEFAULT_PASSPHRASE_COUNT = 5;

/**
 * Generate multiple AI-enhanced passphrases in parallel
 * Pure function that can be used in any environment (web, CLI, etc.)
 */
export async function generateMultipleAiPassphrases(
  passwordGenerator: PasswordGenerator,
  model: LanguageModel,
  generatorSettings?: Partial<GeneratorSettings>,
  count: number = DEFAULT_PASSPHRASE_COUNT,
): Promise<PassphraseDetails[]> {
  const settings = {
    ...defaultGeneratorSettings,
    ...generatorSettings,
  };

  // Generate multiple base passphrases in parallel
  const baseDetailsArray = await passwordGenerator.generateMultiple(
    count,
    generatorSettings,
  );

  // Enhance all passphrases in parallel
  const enhancedDetailsPromises = baseDetailsArray.map(async (details) => {
    try {
      const aiDetails = await aiEnhance(details, model);
      const passphrase = settings.stripUmlauts
        ? PasswordGenerator.stripUmlauts(aiDetails.passphrase)
        : aiDetails.passphrase;
      return { ...aiDetails, passphrase };
    } catch (error) {
      // If AI enhancement fails, return the original passphrase
      console.warn("AI enhancement failed for one passphrase:", error);
      return details;
    }
  });

  return await Promise.all(enhancedDetailsPromises);
}
