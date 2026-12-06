import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";

export type SaveStatus = "saved" | "pending" | "saving" | "conflict" | "error";

// Saves tweaks a moment after the last change. Each save sends the version it started from, so it
// never overwrites a newer version from an agent or another person; that ends in "conflict".
export function useOptionSave(
  optionId: string,
  startVersion: number,
  getHtml: () => string | null,
) {
  const trpc = useTRPC();
  const save = useMutation(trpc.prototypes.saveOption.mutationOptions());
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [baseVersion, setBaseVersion] = useState(startVersion);
  const base = useRef(startVersion);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const dirty = useRef(false);
  const running = useRef(false);
  // The HTML is read at each change, so a save after the frame is gone still has it.
  const latest = useRef<string | null>(null);
  const getHtmlRef = useRef(getHtml);
  getHtmlRef.current = getHtml;

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    if (!dirty.current || running.current) return;
    const html = latest.current;
    if (html === null) return;
    dirty.current = false;
    running.current = true;
    setStatus("saving");
    try {
      const result = await save.mutateAsync({
        optionId,
        html,
        baseVersion: base.current,
      });
      running.current = false;
      if (!result.ok) {
        dirty.current = true;
        setStatus("conflict");
        return;
      }
      base.current = result.version;
      setBaseVersion(result.version);
      if (dirty.current) {
        setStatus("pending");
        timer.current = setTimeout(() => void flush(), 400);
      } else setStatus("saved");
    } catch {
      running.current = false;
      dirty.current = true;
      setStatus("error");
    }
  }, [optionId, save]);

  const changed = useCallback(() => {
    latest.current = getHtmlRef.current();
    dirty.current = true;
    setStatus((old) => (old === "conflict" ? old : "pending"));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 800);
  }, [flush]);

  // After a reload from the server: start over from that version.
  const reset = useCallback((version: number) => {
    clearTimeout(timer.current);
    dirty.current = false;
    base.current = version;
    setBaseVersion(version);
    setStatus("saved");
  }, []);

  // "Keep mine" after a conflict: save the local HTML over the newer version.
  const overwrite = useCallback(
    (version: number) => {
      latest.current = getHtmlRef.current() ?? latest.current;
      base.current = version;
      setBaseVersion(version);
      dirty.current = true;
      setStatus("pending");
      void flush();
    },
    [flush],
  );

  // Leaving the page saves what is left, and the browser warns while a save is open.
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty.current || running.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      void flush();
    };
  }, [flush]);

  return {
    status,
    baseVersion,
    isDirty: () => dirty.current || running.current,
    changed,
    flush,
    reset,
    overwrite,
  };
}
