import type { ReactNode } from "react";

export function Page({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-4 pt-8 pb-16 sm:px-8 sm:pt-12">
      {children}
    </main>
  );
}
