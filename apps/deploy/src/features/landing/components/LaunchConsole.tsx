import type { KeyboardEvent } from "react";
import { useCallback, useRef, useState } from "react";
import { DemoPanel } from "~/features/landing/components/DemoPanel";
import { RotatingPlaceholder } from "~/features/landing/components/RotatingPlaceholder";
import { EXAMPLE_PROMPTS } from "~/features/landing/launch-prompt";
import { MAX_LAUNCH_PROMPT_LENGTH } from "~/features/landing/prompt-handoff";
import { useLaunchDemo } from "~/features/landing/use-launch-demo";
import { Button } from "~/ui/Button";
import { GlassPanel } from "~/ui/GlassPanel";

// The hero: a prompt box that plays a scripted launch plan. No request leaves the browser.
export function LaunchConsole({ initialPrompt }: { initialPrompt?: string }) {
  const [value, setValue] = useState(initialPrompt ?? "");
  const example = useRef<string>(EXAMPLE_PROMPTS[0]);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const demo = useLaunchDemo();
  const busy = demo.state.phase !== "idle";

  const onExample = useCallback((text: string) => {
    example.current = text;
  }, []);

  function submit() {
    const prompt = value.trim() || example.current;
    if (!value.trim()) setValue(prompt);
    demo.start(prompt);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      submit();
    }
  }

  function reset() {
    demo.reset();
    setValue("");
    inputRef.current?.focus();
  }

  return (
    <GlassPanel brackets className="relative w-full">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        className="flex flex-col gap-3 p-4 sm:p-6"
      >
        <label
          htmlFor="launch-prompt"
          className="text-fg-muted flex items-center gap-2 text-sm"
        >
          <span aria-hidden className="text-ion font-mono">
            &gt;
          </span>
          Describe your app and where it should live
        </label>
        <div className="relative text-base leading-relaxed sm:text-lg">
          <textarea
            id="launch-prompt"
            ref={inputRef}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={onKeyDown}
            maxLength={MAX_LAUNCH_PROMPT_LENGTH}
            rows={3}
            placeholder={EXAMPLE_PROMPTS[0]}
            aria-describedby="launch-prompt-hint"
            className="text-fg block [field-sizing:content] min-h-[7.5rem] w-full resize-none bg-transparent outline-none placeholder:text-transparent focus-visible:shadow-none focus-visible:outline-none sm:min-h-[5.75rem]"
          />
          {value === "" ? (
            <RotatingPlaceholder active={!busy} onChange={onExample} />
          ) : null}
        </div>
        <div className="border-line flex flex-wrap items-center justify-between gap-3 border-t pt-3">
          <p id="launch-prompt-hint" className="text-fg-subtle text-sm">
            A demo plan with real prices. Nothing is created or charged.
          </p>
          <Button
            type="submit"
            variant={busy ? "secondary" : "primary"}
            size="lg"
            className="max-sm:w-full"
          >
            {busy ? "Plan again" : "Plan my launch"}
          </Button>
        </div>
      </form>
      <DemoPanel state={demo.state} onLaunch={demo.launch} onReset={reset} />
    </GlassPanel>
  );
}
