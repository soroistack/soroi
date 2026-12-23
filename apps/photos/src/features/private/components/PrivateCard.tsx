import type { FormEvent, ReactNode } from "react";
import { Lock } from "lucide-react";

export function PrivateCard({
  title,
  description,
  onSubmit,
  children,
}: {
  title: string;
  description: string;
  onSubmit: () => void;
  children: ReactNode;
}) {
  return (
    <div className="flex justify-center px-4 py-16 md:py-24">
      <form
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          onSubmit();
        }}
        className="rounded-panel border-line bg-surface flex w-full max-w-sm flex-col gap-5 border p-6"
      >
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="bg-raised text-accent grid size-12 place-items-center rounded-full">
            <Lock className="size-5" />
          </span>
          <h1 className="font-display text-xl font-medium">{title}</h1>
          <p className="text-fg-muted text-sm">{description}</p>
        </div>
        {children}
      </form>
    </div>
  );
}
