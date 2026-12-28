"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { generateSamples, type Sample } from "@/app/admin/passphrases/actions";
import {
  checkPassphrase,
  MAX_WORD_COUNT,
  MIN_WORD_COUNT,
} from "@/app/passphrase/ai/checks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";

/** The model the site generates with. */
const DEFAULT_MODEL = "openai/gpt-6-luna";
const MAX_COUNT = 50;

type Run = { modelId: string; samples: Sample[] };

export function PromptTester({ modelIds }: { modelIds: string[] }) {
  const t = useTranslations("Admin.passphrases");
  const [modelId, setModelId] = useState(DEFAULT_MODEL);
  const [count, setCount] = useState("10");
  const [runs, setRuns] = useState<Run[]>([]);
  // Errors thrown in a transition show the error page
  const [isPending, startTransition] = useTransition();

  function generate(event: FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const samples = await generateSamples(modelId, Number(count));
      setRuns((previous) => [{ modelId, samples }, ...previous]);
    });
  }

  return (
    <>
      <form onSubmit={generate} className="flex w-full items-end gap-2">
        <div className="min-w-0 grow space-y-2">
          <Label htmlFor="model">{t("model")}</Label>
          <NativeSelect
            id="model"
            value={modelId}
            onChange={(event) => setModelId(event.target.value)}
          >
            {modelIds.map((id) => (
              <NativeSelectOption key={id} value={id}>
                {id}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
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
          {t(isPending ? "generating" : "generate")}
        </Button>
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
  const rows = run.samples.map(({ seed, passphrase }) => {
    const checks = checkPassphrase(passphrase, seed[seed.length - 1]);
    const failed = (["number", "capital", "length"] as const).filter(
      (check) => !checks[check],
    );
    return { seed, passphrase, failed };
  });

  return (
    <section className="w-full space-y-2">
      <h2 className="text-xl break-all">{run.modelId}</h2>
      <p className="text-sm text-muted-foreground">
        {t("summary", {
          passed: rows.filter(({ failed }) => failed.length === 0).length,
          total: rows.length,
        })}
      </p>
      <table className="w-full text-sm">
        <thead className="text-left text-muted-foreground">
          <tr>
            <th className="py-1 pr-4 font-medium">{t("passphrase")}</th>
            <th className="py-1 pr-4 font-medium">{t("seed")}</th>
            <th className="py-1 font-medium">{t("checks")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ seed, passphrase, failed }, index) => (
            <tr key={index} className="border-t align-top">
              <td className="py-1 pr-4 wrap-anywhere">{passphrase}</td>
              <td className="py-1 pr-4 wrap-anywhere text-muted-foreground">
                {seed.join(", ")}
              </td>
              <td className="py-1">
                {failed.length === 0
                  ? t("passed")
                  : failed
                      .map((check) =>
                        t(`failed.${check}`, {
                          min: MIN_WORD_COUNT,
                          max: MAX_WORD_COUNT,
                        }),
                      )
                      .join(", ")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
