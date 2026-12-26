"use client";

import { useState, type ChangeEvent } from "react";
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
type FileError = "notUtf8" | "empty";

export function UploadWizard() {
  const t = useTranslations("Admin.upload");
  const [stepIndex, setStepIndex] = useState(0);
  const [file, setFile] = useState<SelectedFile>();
  const [fileError, setFileError] = useState<FileError>();
  const [saveState, setSaveState] = useState<"idle" | "saving" | "failed">(
    "idle",
  );
  const router = useRouter();
  const [options, setOptions] = useState<CleaningOptions>({
    trimDashes: true,
    removeDuplicates: true,
  });

  const step = steps[stepIndex];
  const result = file && cleanWords(file.parsed.words, options);

  async function selectFile(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0];
    setFile(undefined);
    setFileError(undefined);
    if (!selected) return;

    try {
      const parsed = parseWordFile(decodeUtf8(await selected.arrayBuffer()));
      if (parsed.words.length === 0) setFileError("empty");
      else setFile({ name: selected.name, parsed });
    } catch {
      setFileError("notUtf8");
    }
  }

  async function save() {
    if (!file || !result) return;
    setSaveState("saving");
    try {
      const response = await fetch("/admin/word-list/versions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: file.name, words: result.words }),
      });
      if (!response.ok) throw new Error(`Status ${response.status}`);
      const { id } = await response.json();
      router.push(`/admin?${new URLSearchParams({ version: id })}`);
    } catch (error) {
      console.error("Failed to save word list", error);
      setSaveState("failed");
    }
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
        {fileError && (
          <p role="alert" className="text-sm text-destructive">
            {t(`file.${fileError}`)}
          </p>
        )}
      </div>

      {step === "clean" && result && (
        <CleanStep options={options} result={result} onChange={setOptions} />
      )}
      {step === "review" && result && <ReviewStep words={result.words} />}
      {step === "review" && <p className="text-sm">{t("saveHelp")}</p>}
      {saveState === "failed" && (
        <p role="alert" className="text-sm text-destructive">
          {t("saveError")}
        </p>
      )}

      <div className="flex justify-between">
        <Button
          variant="outline"
          disabled={stepIndex === 0 || saveState === "saving"}
          onClick={() => setStepIndex(stepIndex - 1)}
        >
          {t("previous")}
        </Button>
        {step === "review" ? (
          <Button
            disabled={saveState === "saving" || !result?.words.length}
            onClick={save}
          >
            {t(saveState === "saving" ? "saving" : "save")}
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
