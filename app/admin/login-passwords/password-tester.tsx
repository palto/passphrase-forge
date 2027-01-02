"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import {
  generateLoginPasswords,
  type Run,
} from "@/app/admin/login-passwords/actions";
import {
  addProgress,
  AgentLog,
  type AgentLogs,
} from "@/app/admin/login-passwords/agent-log";
import { ModelSelect } from "@/app/admin/model-select";
import {
  defaultRules,
  type LoginPasswordRules,
} from "@/app/passphrase/login-password-rules";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

const roles = ["writer", "proofreader"] as const;
const numberFields = [
  ["count", 1, 50],
  ["wordCount", 2, 6],
  ["numberCount", 1, 3],
  ["digits", 1, 4],
] as const;
const lengthFields = ["minLength", "maxLength"] as const;

type Models = Record<(typeof roles)[number], string>;
type NumberField =
  (typeof numberFields)[number][0] | (typeof lengthFields)[number];
type ShownRun = Run & {
  models: { writer: string; proofreader?: string };
  rules: LoginPasswordRules;
  logs: AgentLogs;
};

export function PasswordTester({
  modelIds,
  defaultModels,
}: {
  modelIds: string[];
  defaultModels: Models;
}) {
  const t = useTranslations("Admin.loginPasswords");
  const [models, setModels] = useState(defaultModels);
  const [proofreads, setProofreads] = useState(true);
  // Strings, so that a field can be empty while typing
  const [numbers, setNumbers] = useState<Record<NumberField, string>>({
    count: "10",
    wordCount: String(defaultRules.wordCount),
    numberCount: String(defaultRules.numberCount),
    digits: String(defaultRules.digits),
    minLength: String(defaultRules.minLength ?? ""),
    maxLength: String(defaultRules.maxLength ?? ""),
  });
  const [blockSimple, setBlockSimple] = useState(defaultRules.blockSimple);
  const [specialCharacters, setSpecialCharacters] = useState("");
  const [extraInstructions, setExtraInstructions] = useState("");
  const [runs, setRuns] = useState<ShownRun[]>([]);
  const [logs, setLogs] = useState<AgentLogs>([]);
  // Errors thrown in a transition show the error page
  const [isPending, startTransition] = useTransition();

  function generate(event: FormEvent) {
    event.preventDefault();
    const rules = {
      wordCount: Number(numbers.wordCount),
      numberCount: Number(numbers.numberCount),
      digits: Number(numbers.digits),
      minLength: Number(numbers.minLength) || undefined,
      maxLength: Number(numbers.maxLength) || undefined,
      blockSimple,
      specialCharacters: specialCharacters.replace(/\s/g, ""),
      extraInstructions: extraInstructions.trim(),
    };
    const usedModels = {
      writer: models.writer,
      proofreader: proofreads ? models.proofreader : undefined,
    };
    startTransition(async () => {
      const events = await generateLoginPasswords(
        Number(numbers.count),
        usedModels,
        rules,
      );
      let logs: AgentLogs = [];
      setLogs(logs);
      const reader = events.getReader();
      while (true) {
        const { done, value: event } = await reader.read();
        if (done) break;
        if (event.type === "progress") {
          logs = addProgress(logs, event.agent, event.progress);
          setLogs(logs);
        } else {
          const run = { ...event.run, models: usedModels, rules, logs };
          setRuns((previous) => [run, ...previous]);
        }
      }
    });
  }

  return (
    <>
      <form onSubmit={generate} className="w-full space-y-4">
        <div className="flex flex-wrap gap-4">
          {roles.map((role) => (
            <div key={role} className="flex min-w-0 flex-col gap-2">
              <Label htmlFor={role}>{t(role)}</Label>
              <ModelSelect
                id={role}
                modelIds={modelIds}
                value={models[role]}
                onChange={(id) => setModels({ ...models, [role]: id })}
              />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 items-end gap-4 sm:grid-cols-3">
          {numberFields.map(([field, min, max]) => (
            <div key={field} className="space-y-2">
              <Label htmlFor={field}>{t(field)}</Label>
              <Input
                id={field}
                type="number"
                min={min}
                max={max}
                required
                value={numbers[field]}
                onChange={(event) =>
                  setNumbers({ ...numbers, [field]: event.target.value })
                }
              />
            </div>
          ))}
          {lengthFields.map((field) => (
            <div key={field} className="space-y-2">
              <Label htmlFor={field}>{t(field)}</Label>
              <Input
                id={field}
                type="number"
                min={(field === "maxLength" && numbers.minLength) || 1}
                max={100}
                placeholder={t("noLimit")}
                value={numbers[field]}
                onChange={(event) =>
                  setNumbers({ ...numbers, [field]: event.target.value })
                }
              />
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-1">
            <Label htmlFor="proofreads">{t("proofreads")}</Label>
            <p id="proofreadsHelp" className="text-sm text-muted-foreground">
              {t("proofreadsHelp")}
            </p>
          </div>
          <Switch
            id="proofreads"
            aria-describedby="proofreadsHelp"
            checked={proofreads}
            onCheckedChange={setProofreads}
          />
        </div>
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-1">
            <Label htmlFor="blockSimple">{t("blockSimple")}</Label>
            <p id="blockSimpleHelp" className="text-sm text-muted-foreground">
              {t("blockSimpleHelp")}
            </p>
          </div>
          <Switch
            id="blockSimple"
            aria-describedby="blockSimpleHelp"
            checked={blockSimple}
            onCheckedChange={setBlockSimple}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="specialCharacters">{t("specialCharacters")}</Label>
          <Input
            id="specialCharacters"
            aria-describedby="specialCharactersHelp"
            autoComplete="off"
            placeholder="!?+-"
            value={specialCharacters}
            onChange={(event) => setSpecialCharacters(event.target.value)}
          />
          <p
            id="specialCharactersHelp"
            className="text-sm text-muted-foreground"
          >
            {t("specialCharactersHelp")}
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="extraInstructions">{t("extraInstructions")}</Label>
          <Textarea
            id="extraInstructions"
            aria-describedby="extraInstructionsHelp"
            value={extraInstructions}
            onChange={(event) => setExtraInstructions(event.target.value)}
          />
          <p
            id="extraInstructionsHelp"
            className="text-sm text-muted-foreground"
          >
            {t("extraInstructionsHelp")}
          </p>
        </div>
        <Button type="submit" disabled={isPending}>
          {t(isPending ? "generating" : "generate")}
        </Button>
      </form>

      {isPending && (
        <section className="w-full space-y-2">
          <h2 className="text-xl">{t("log.title")}</h2>
          <AgentLog logs={logs} />
        </section>
      )}
      {runs.map((run, index) => (
        // Runs are only added to the start, so this number stays the same
        <RunResult key={runs.length - index} run={run} />
      ))}
    </>
  );
}

function RunResult({ run }: { run: ShownRun }) {
  const t = useTranslations("Admin.loginPasswords");
  const settings = [
    ...roles.map((role) => [role, run.models[role] ?? t("none")] as const),
    ...(["wordCount", "numberCount", "digits"] as const).map(
      (field) => [field, run.rules[field]] as const,
    ),
    ...lengthFields.map(
      (field) => [field, run.rules[field] ?? t("noLimit")] as const,
    ),
    ["blockSimple", t(run.rules.blockSimple ? "yes" : "no")],
    ["specialCharacters", run.rules.specialCharacters || t("none")],
    ["extraInstructions", run.rules.extraInstructions || t("none")],
  ] as const;

  return (
    <section className="w-full space-y-2">
      <h2 className="text-xl">
        {t("summary", {
          accepted: run.passwords.filter(
            ({ problems, verdict }) =>
              problems.length === 0 && verdict?.accepted !== false,
          ).length,
          total: run.passwords.length,
          seconds: run.seconds,
          cost: run.cost,
        })}
      </h2>
      <details className="text-sm">
        <summary>{t("usedSettings")}</summary>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-md border p-3">
          {settings.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{t(label)}</dt>
              <dd className="wrap-anywhere whitespace-pre-wrap">{value}</dd>
            </div>
          ))}
        </dl>
      </details>
      <details className="text-sm">
        <summary>{t("log.title")}</summary>
        <div className="mt-2">
          <AgentLog logs={run.logs} />
        </div>
      </details>
      <table className="w-full table-fixed text-sm">
        <thead className="text-left text-muted-foreground">
          <tr>
            <th className="py-1 pr-4 font-medium">{t("password")}</th>
            <th className="py-1 font-medium">{t("sentence")}</th>
          </tr>
        </thead>
        <tbody>
          {run.passwords.map(
            ({ password, sentence, problems, verdict }, index) => (
              <tr key={index} className="border-t align-top">
                <td className="py-1 pr-4 font-mono wrap-anywhere">
                  {password}{" "}
                  <span className="font-sans text-muted-foreground">
                    {password.length}
                  </span>
                </td>
                <td className="py-1 wrap-anywhere">
                  {sentence}
                  {problems.length > 0 && (
                    <p className="text-destructive">
                      {problems.map((name) => t(`problems.${name}`)).join(", ")}
                    </p>
                  )}
                  {verdict && !verdict.accepted && (
                    <p className="text-destructive">
                      {t("rejected", { comment: verdict.comment })}
                    </p>
                  )}
                </td>
              </tr>
            ),
          )}
        </tbody>
      </table>
    </section>
  );
}
