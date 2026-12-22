import type { ReactNode } from "react";
import type { ImportPlan, SkippedItem } from "./import-plan";
import { useState } from "react";
import { Button } from "../buttons/Button";
import { ImportFilePicker } from "./ImportFilePicker";
import { SkippedList } from "./SkippedList";

type Step =
  | { name: "pick"; reading: boolean; error: string | null }
  | { name: "preview"; file: string; plan: ImportPlan; done: number | null }
  | {
      name: "finished";
      done: number;
      total: number;
      refused: SkippedItem[];
      error: string | null;
    };

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong. Try again.";

/** Picks a file, shows what the import will do, and writes only after the person agrees. */
export function ImportPanel({
  accept,
  hint,
  folder = false,
  read,
  finished,
}: {
  accept: string;
  hint: string;
  folder?: boolean;
  // Throws an Error with a message for the person when the file cannot be used.
  read: (files: File[]) => Promise<ImportPlan>;
  // Shown after the import, for example a link to the new items.
  finished: ReactNode;
}) {
  const [step, setStep] = useState<Step>({
    name: "pick",
    reading: false,
    error: null,
  });
  const restart = () => setStep({ name: "pick", reading: false, error: null });

  async function pick(files: File[]) {
    setStep({ name: "pick", reading: true, error: null });
    try {
      const plan = await read(files);
      const folderName = files[0]!.webkitRelativePath.split("/")[0];
      setStep({
        name: "preview",
        file: folderName || files.map((file) => file.name).join(", "),
        plan,
        done: null,
      });
    } catch (error) {
      setStep({ name: "pick", reading: false, error: messageOf(error) });
    }
  }

  async function run(file: string, plan: ImportPlan) {
    let done = 0;
    const show = (next: number) => {
      done = next;
      setStep({ name: "preview", file, plan, done });
    };
    show(0);
    const end = { name: "finished", total: plan.total } as const;
    try {
      const refused = await plan.run(show);
      setStep({
        ...end,
        done: plan.total - refused.length,
        refused,
        error: null,
      });
    } catch (error) {
      setStep({ ...end, done, refused: [], error: messageOf(error) });
    }
  }

  if (step.name === "pick")
    return (
      <div className="flex flex-col gap-3">
        <ImportFilePicker
          accept={accept}
          hint={hint}
          folder={folder}
          busy={step.reading}
          onPick={(files) => void pick(files)}
        />
        {step.error ? (
          <p role="alert" className="text-danger text-sm">
            {step.error}
          </p>
        ) : null}
      </div>
    );

  if (step.name === "finished")
    return (
      <div className="flex flex-col gap-4" role="status">
        <p className="font-medium">
          Imported {step.done} of {step.total}.
        </p>
        {step.error ? (
          <p className="text-danger text-sm">
            The import stopped: {step.error} Import the same file again to go
            on. It makes no duplicates.
          </p>
        ) : null}
        <SkippedList items={step.refused} />
        <div className="flex flex-wrap items-center gap-2">
          {finished}
          <Button variant="ghost" onClick={restart}>
            Import another file
          </Button>
        </div>
      </div>
    );

  const { plan, done } = step;
  const running = done !== null;
  return (
    <div className="flex flex-col gap-5">
      <p className="font-medium break-all">{step.file}</p>
      <ul className="flex flex-col gap-1">
        {plan.counts
          .filter((line) => line.count > 0)
          .map((line) => (
            <li key={line.label} className="flex items-baseline gap-3">
              <span className="min-w-8 text-lg font-medium tabular-nums">
                {line.count}
              </span>
              <span className="text-fg-muted">{line.label}</span>
            </li>
          ))}
      </ul>
      {plan.notes.length > 0 ? (
        <ul className="text-fg-muted flex max-w-prose list-disc flex-col gap-1 pl-5 text-sm">
          {plan.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      ) : null}
      <SkippedList items={plan.skipped} />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="primary"
          loading={running}
          disabled={plan.total === 0}
          onClick={() => void run(step.file, plan)}
        >
          {running
            ? `Importing ${done} of ${plan.total}`
            : plan.total === 0
              ? "Nothing to import"
              : `Import ${plan.total}`}
        </Button>
        <Button variant="ghost" disabled={running} onClick={restart}>
          Choose another file
        </Button>
      </div>
    </div>
  );
}
