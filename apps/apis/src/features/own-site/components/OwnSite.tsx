import { useState } from "react";
import { FrameworkSetup } from "~/features/own-site/components/FrameworkSetup";
import { frameworks } from "~/features/own-site/frameworks";

export function OwnSite() {
  const [framework, setFramework] = useState(frameworks[0]!);
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">
          Or show the docs on your own site
        </h2>
        <p className="text-fg-muted max-w-prose">
          A package reads your code and adds the docs page to your app. It works
          on its own, so that API does not show up here.
        </p>
      </div>
      <FrameworkSetup framework={framework} onPick={setFramework} />
    </section>
  );
}
