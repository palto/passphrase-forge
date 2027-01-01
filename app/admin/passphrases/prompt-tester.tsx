"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import {
  comparePrompts,
  judgeSamples,
  saveSetup,
  type Sample,
} from "@/app/admin/passphrases/actions";
import type { Verdict } from "@/app/admin/passphrases/judge";
import type { TestModel } from "@/app/admin/passphrases/models";
import {
  checkPassphrase,
  MAX_WORD_COUNT,
  MIN_WORD_COUNT,
} from "@/app/passphrase/ai/checks";
import type { ReasoningLevel } from "@/app/passphrase/ai/core";
import type { LiveSetup } from "@/app/passphrase/live-setup";
import { Button } from "@/components/ui/button";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
  ComboboxValue,
} from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";

const MAX_COUNT = 50;

const DEFAULT_LEVELS: Levels = {
  live: "provider-default",
  draft: "provider-default",
};

const prompts = ["live", "draft"] as const;

type Levels = Record<(typeof prompts)[number], ReasoningLevel>;
type Run = {
  modelId: string;
  draftPrompt: string;
  levels: Levels;
  samples: Sample[];
};

export function PromptTester({
  models,
  liveSetup,
}: {
  models: TestModel[];
  liveSetup: LiveSetup;
}) {
  const t = useTranslations("Admin.passphrases");
  const [draftPrompt, setDraftPrompt] = useState(liveSetup.prompt);
  const [modelId, setModelId] = useState(liveSetup.modelId);
  const [levels, setLevels] = useState<Levels>({
    live: liveSetup.reasoning,
    draft: liveSetup.reasoning,
  });
  const [count, setCount] = useState("10");
  const [runs, setRuns] = useState<Run[]>([]);
  // Errors thrown in a transition show the error page
  const [isPending, startTransition] = useTransition();
  const [isSaving, startSaving] = useTransition();
  const isLive =
    draftPrompt === liveSetup.prompt &&
    modelId === liveSetup.modelId &&
    levels.draft === liveSetup.reasoning;

  function compare(event: FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const samples = await comparePrompts(
        modelId,
        Number(count),
        draftPrompt,
        levels,
      );
      setRuns((previous) => [
        { modelId, draftPrompt, levels, samples },
        ...previous,
      ]);
    });
  }

  return (
    <>
      <form onSubmit={compare} className="w-full space-y-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="draft">{t("draftPrompt")}</Label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={draftPrompt === liveSetup.prompt}
              onClick={() => setDraftPrompt(liveSetup.prompt)}
            >
              {t("reset")}
            </Button>
          </div>
          <Textarea
            id="draft"
            required
            className="max-h-96"
            value={draftPrompt}
            onChange={(event) => setDraftPrompt(event.target.value)}
          />
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex min-w-0 flex-col gap-2">
            <Label htmlFor="model">{t("model")}</Label>
            <Combobox
              items={models.map(({ id }) => id)}
              value={modelId}
              onValueChange={(id) => {
                if (!id) return;
                setModelId(id);
                // Models support different levels
                setLevels(DEFAULT_LEVELS);
              }}
            >
              <ComboboxTrigger
                id="model"
                render={
                  <Button
                    variant="outline"
                    className="w-72 max-w-full justify-between font-normal"
                  />
                }
              >
                <span className="truncate">
                  <ComboboxValue />
                </span>
              </ComboboxTrigger>
              <ComboboxContent>
                <ComboboxInput
                  showTrigger={false}
                  placeholder={t("searchModels")}
                />
                <ComboboxEmpty>{t("noModels")}</ComboboxEmpty>
                <ComboboxList>
                  {(id: string) => (
                    <ComboboxItem key={id} value={id}>
                      {id}
                    </ComboboxItem>
                  )}
                </ComboboxList>
              </ComboboxContent>
            </Combobox>
          </div>
          {prompts.map((prompt) => (
            <div key={prompt} className="space-y-2">
              <Label htmlFor={`${prompt}-level`}>{t(`level.${prompt}`)}</Label>
              <NativeSelect
                id={`${prompt}-level`}
                value={levels[prompt]}
                onChange={(event) =>
                  setLevels({
                    ...levels,
                    [prompt]: event.target.value as ReasoningLevel,
                  })
                }
              >
                <NativeSelectOption value="provider-default">
                  {t("level.default")}
                </NativeSelectOption>
                {models
                  .find(({ id }) => id === modelId)
                  ?.levels.map((level) => (
                    <NativeSelectOption key={level} value={level}>
                      {level}
                    </NativeSelectOption>
                  ))}
              </NativeSelect>
            </div>
          ))}
          <div className="w-24 shrink-0 space-y-2">
            <Label htmlFor="count">{t("count")}</Label>
            <Input
              id="count"
              type="number"
              min={1}
              max={MAX_COUNT}
              required
              value={count}
              onChange={(event) => setCount(event.target.value)}
            />
          </div>
          <Button type="submit" disabled={isPending}>
            {t(isPending ? "comparing" : "compare")}
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Button
            type="button"
            variant="outline"
            disabled={isSaving || isLive || !draftPrompt.trim()}
            onClick={() =>
              startSaving(() =>
                saveSetup({
                  modelId,
                  prompt: draftPrompt,
                  reasoning: levels.draft,
                }),
              )
            }
          >
            {t(isSaving ? "saving" : "save")}
          </Button>
          <p className="text-sm text-muted-foreground">
            {t("inUse", {
              model: liveSetup.modelId,
              level:
                liveSetup.reasoning === "provider-default"
                  ? t("level.default")
                  : liveSetup.reasoning,
            })}
          </p>
        </div>
      </form>

      {runs.map((run, index) => (
        // Runs are only added to the start, so this number stays the same
        <RunResult key={runs.length - index} run={run} />
      ))}
    </>
  );
}

function RunResult({ run }: { run: Run }) {
  const t = useTranslations("Admin.passphrases");
  const [verdicts, setVerdicts] =
    useState<Awaited<ReturnType<typeof judgeSamples>>>();
  const [isPending, startTransition] = useTransition();
  const rows = run.samples.map(({ seed, live, draft }, index) => {
    const number = seed[seed.length - 1];
    return {
      seed,
      live: {
        ...live,
        failed: failedChecks(live.passphrase, number),
        verdict: verdicts?.[index].live,
      },
      draft: {
        ...draft,
        failed: failedChecks(draft.passphrase, number),
        verdict: verdicts?.[index].draft,
      },
    };
  });

  return (
    <section className="w-full space-y-2">
      <h2 className="text-xl break-all">{run.modelId}</h2>
      <details className="text-sm">
        <summary>{t("usedDraft")}</summary>
        <p className="mt-2 rounded-md border p-3 whitespace-pre-wrap">
          {run.draftPrompt}
        </p>
      </details>
      {!verdicts && (
        <Button
          variant="outline"
          size="sm"
          disabled={isPending}
          onClick={() =>
            startTransition(async () => {
              setVerdicts(await judgeSamples(run.samples));
            })
          }
        >
          {t(isPending ? "judging" : "judge")}
        </Button>
      )}
      <table className="w-full table-fixed text-sm">
        <thead className="text-left align-top text-muted-foreground">
          <tr>
            <th className="w-1/4 py-1 pr-4 font-medium">{t("seed")}</th>
            {prompts.map((prompt) => (
              <th key={prompt} className="py-1 pr-4 font-medium">
                {t(prompt)}
                <p className="font-normal">
                  {t("summary", {
                    passed: rows.filter((row) => !row[prompt].failed.length)
                      .length,
                    total: rows.length,
                  })}
                </p>
                <p className="font-normal">
                  {t("speed", {
                    level:
                      run.levels[prompt] === "provider-default"
                        ? t("level.default")
                        : run.levels[prompt],
                    seconds: median(rows.map((row) => row[prompt].seconds)),
                  })}
                </p>
                <p className="font-normal">
                  {t("cost", {
                    cost: average(rows.map((row) => row[prompt].cost)) * 1000,
                  })}
                </p>
                {verdicts && (
                  <p className="font-normal">
                    {t("quality", {
                      good: average(
                        rows.map(({ [prompt]: { failed, verdict } }) =>
                          !failed.length && isGood(verdict) ? 1 : 0,
                        ),
                      ),
                      related: average(
                        rows.map((row) => row[prompt].verdict?.related ?? 0),
                      ),
                      total: rows[0].seed.length - 1,
                    })}
                  </p>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-t align-top">
              <td className="py-1 pr-4 wrap-anywhere text-muted-foreground">
                {row.seed.join(", ")}
              </td>
              {prompts.map((prompt) => (
                <td key={prompt} className="py-1 pr-4 wrap-anywhere">
                  {row[prompt].passphrase}{" "}
                  <span className="whitespace-nowrap text-muted-foreground">
                    {t("seconds", { seconds: row[prompt].seconds })}
                  </span>
                  {row[prompt].failed.length > 0 && (
                    <p className="text-destructive">
                      {row[prompt].failed
                        .map((check) =>
                          t(`failed.${check}`, {
                            min: MIN_WORD_COUNT,
                            max: MAX_WORD_COUNT,
                          }),
                        )
                        .join(", ")}
                    </p>
                  )}
                  {row[prompt].verdict && !isGood(row[prompt].verdict) && (
                    <p className="text-destructive">
                      {row[prompt].verdict.comment}
                    </p>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function failedChecks(passphrase: string, number: string) {
  const checks = checkPassphrase(passphrase, number);
  return (["number", "capital", "length"] as const).filter(
    (check) => !checks[check],
  );
}

/** Correct Finnish that makes sense and uses everyday words. */
function isGood(verdict?: Verdict) {
  return verdict && verdict.grammar && verdict.sense && verdict.easy;
}

function average(values: number[]) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function median(values: number[]) {
  return values.sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
}
