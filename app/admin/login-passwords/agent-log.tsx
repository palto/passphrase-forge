import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import type { Progress } from "@/app/passphrase/login-passwords";

/** The steps of each agent, in the order they started. */
export type AgentLogs = Progress[][];

/** Adds a step, or continues the last one when both are thinking. */
export function addProgress(
  logs: AgentLogs,
  agent: number,
  progress: Progress,
): AgentLogs {
  const steps = logs[agent] ?? [];
  const last = steps.at(-1);
  const next = [...logs];
  if (progress.type === "thinking" && last?.type === "thinking") {
    next[agent] = [
      ...steps.slice(0, -1),
      { type: "thinking", text: last.text + progress.text },
    ];
  } else if (progress.type !== "thinking" || progress.text.trim()) {
    next[agent] = [...steps, progress];
  }
  return next;
}

export function AgentLog({ logs }: { logs: AgentLogs }) {
  const t = useTranslations("Admin.loginPasswords.log");
  // Agents that have not started yet leave holes, which Array.from fills
  const agents = Array.from(logs, (steps) => steps ?? []);

  if (agents.length === 0) return <p className="text-sm">{t("waiting")}</p>;
  return (
    <div
      className={cn(
        "grid gap-4 text-sm",
        agents.length > 1 && "sm:grid-cols-2",
      )}
    >
      {agents.map((steps, agent) => (
        <div key={agent} className="min-w-0 space-y-1">
          {agents.length > 1 && (
            <h3 className="font-medium">{t("agent", { number: agent + 1 })}</h3>
          )}
          {/* The reversed column keeps the newest step in view */}
          <div className="flex max-h-64 flex-col-reverse overflow-y-auto rounded-md border p-3">
            <ol className="space-y-3 wrap-anywhere">
              {steps.map((step, index) => (
                <li key={index}>
                  <Step step={step} />
                </li>
              ))}
            </ol>
          </div>
        </div>
      ))}
    </div>
  );
}

function Step({ step }: { step: Progress }) {
  const t = useTranslations("Admin.loginPasswords");
  switch (step.type) {
    case "thinking":
      return (
        <>
          <p className="font-medium">{t("log.thinking")}</p>
          <p className="whitespace-pre-wrap text-muted-foreground">
            {step.text.trim()}
          </p>
        </>
      );
    case "draw": {
      const { type, minLength, maxLength, pattern, macSafe } = step.filter;
      const title = [
        t("log.draw", {
          count: step.words.length,
          poolSize: step.poolSize,
          type: t(`log.wordTypes.${type}`),
          min: minLength,
          max: maxLength,
        }),
        ...(pattern ? [t("log.pattern", { pattern })] : []),
        ...(macSafe ? [t("log.macSafe")] : []),
      ].join(", ");
      return (
        <>
          <p className="font-medium">{title}</p>
          <p className="text-muted-foreground">{step.words.join(", ")}</p>
        </>
      );
    }
    case "check":
      return (
        <>
          <p className="font-medium">
            {t("log.check", {
              passed: step.drafts.filter(({ problems }) => !problems.length)
                .length,
              total: step.drafts.length,
            })}
          </p>
          <ul className="text-muted-foreground">
            {step.drafts.map(({ sentence, problems }, index) => (
              <li key={index}>
                {sentence}{" "}
                <span className="text-destructive">
                  {problems.map((name) => t(`problems.${name}`)).join(", ")}
                </span>
              </li>
            ))}
          </ul>
        </>
      );
    case "proofread":
      return <p className="font-medium">{t("log.proofread")}</p>;
  }
}
