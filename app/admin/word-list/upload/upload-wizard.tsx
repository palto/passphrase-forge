"use client";

import {
  useLayoutEffect,
  useState,
  useTransition,
  type ChangeEvent,
} from "react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import {
  cleanWords,
  decodeUtf8,
  hasInnerDash,
  hasSpace,
  parseWordFile,
  type CleaningOptions,
  type CleaningResult,
  type ParsedFile,
} from "@/app/admin/word-list/upload/process-word-list";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

const steps = ["file", "clean", "review"] as const;
const EXAMPLE_COUNT = 5;
const PREVIEW_COUNT = 20;

type SelectedFile = { name: string; parsed: ParsedFile };

/** Starts over on each visit. Next.js keeps the state of hidden pages. */
export function UploadWizard() {
  const [visit, setVisit] = useState(0);
  useLayoutEffect(() => () => setVisit((previous) => previous + 1), []);
  return <WizardSteps key={visit} />;
}

function WizardSteps() {
  const t = useTranslations("Admin.upload");
  const [stepIndex, setStepIndex] = useState(0);
  const [file, setFile] = useState<SelectedFile>();
  // Errors thrown in a transition show the error page
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const [options, setOptions] = useState<CleaningOptions>({
    trimDashes: true,
    removeDuplicates: true,
  });

  const step = steps[stepIndex];
  const result = file && cleanWords(file.parsed.words, options);

  function selectFile(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0];
    setFile(undefined);
    if (!selected) return;

    startTransition(async () => {
      const parsed = parseWordFile(decodeUtf8(await selected.arrayBuffer()));
      setFile({ name: selected.name, parsed });
    });
  }

  function save() {
    startTransition(async () => {
      const response = await fetch("/admin/word-list/versions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: file?.name, words: result?.words }),
      });
      if (!response.ok) throw new Error(`Status ${response.status}`);
      const { id } = await response.json();
      router.push(`/admin?${new URLSearchParams({ version: id })}`);
    });
  }

  return (
    <section className="space-y-4">
      <div>
        <p className="text-sm text-muted-foreground">
          {t("step", { step: stepIndex + 1, total: steps.length })}
        </p>
        <h2 className="text-xl">{t(`${step}.title`)}</h2>
      </div>

      {/* Stays mounted so that going back keeps the chosen file */}
      <div hidden={step !== "file"} className="space-y-2">
        <p className="text-sm">{t("file.help")}</p>
        <Label htmlFor="word-list-file">{t("file.label")}</Label>
        <Input
          id="word-list-file"
          type="file"
          accept=".txt,.tsv,.csv,text/plain"
          onChange={selectFile}
        />
        {file && (
          <p role="status" className="text-sm text-muted-foreground">
            {t(`file.${file.parsed.format}`, {
              rows: file.parsed.words.length,
            })}
          </p>
        )}
      </div>

      {step === "clean" && result && (
        <CleanStep options={options} result={result} onChange={setOptions} />
      )}
      {step === "review" && result && <ReviewStep words={result.words} />}
      {step === "review" && <p className="text-sm">{t("saveHelp")}</p>}

      <div className="flex justify-between">
        <Button
          variant="outline"
          disabled={stepIndex === 0 || isPending}
          onClick={() => setStepIndex(stepIndex - 1)}
        >
          {t("previous")}
        </Button>
        {step === "review" ? (
          <Button disabled={isPending} onClick={save}>
            {t(isPending ? "saving" : "save")}
          </Button>
        ) : (
          <Button disabled={!file} onClick={() => setStepIndex(stepIndex + 1)}>
            {t("next")}
          </Button>
        )}
      </div>
    </section>
  );
}

function CleanStep({
  options,
  result,
  onChange,
}: {
  options: CleaningOptions;
  result: CleaningResult;
  onChange: (options: CleaningOptions) => void;
}) {
  const t = useTranslations("Admin.upload.clean");
  const rows = [
    ["trimDashes", result.trimmedCount],
    ["removeDuplicates", result.duplicateCount],
  ] as const;

  return (
    <div className="space-y-4">
      {rows.map(([option, count]) => (
        <div key={option} className="flex items-center justify-between gap-4">
          <div className="space-y-1">
            <Label htmlFor={option}>{t(option)}</Label>
            <p className="text-sm text-muted-foreground">
              {t(`${option}Result`, { count })}
            </p>
          </div>
          <Switch
            id={option}
            checked={options[option]}
            onCheckedChange={(checked) =>
              onChange({ ...options, [option]: checked })
            }
          />
        </div>
      ))}
    </div>
  );
}

function ReviewStep({ words }: { words: string[] }) {
  const t = useTranslations("Admin.upload.review");
  const format = useFormatter();
  const groups = [
    ["withSpaces", words.filter(hasSpace)],
    ["withInnerDash", words.filter(hasInnerDash)],
  ] as const;

  return (
    <dl className="space-y-3 text-sm">
      <div>
        <dt className="text-muted-foreground">{t("words")}</dt>
        <dd>{format.number(words.length)}</dd>
      </div>
      {groups.map(([label, matches]) => (
        <div key={label}>
          <dt className="text-muted-foreground">{t(label)}</dt>
          <dd>{format.number(matches.length)}</dd>
          {matches.length > 0 && (
            <dd className="text-muted-foreground">
              {t("examples")}: {matches.slice(0, EXAMPLE_COUNT).join(", ")}
            </dd>
          )}
        </div>
      ))}
      <div>
        <dt className="text-muted-foreground">{t("preview")}</dt>
        <dd>{words.slice(0, PREVIEW_COUNT).join(", ")}</dd>
      </div>
    </dl>
  );
}
