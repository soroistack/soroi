import { MethodTag } from "~/features/reference/components/MethodTag";

export function CallLine({ method, path }: { method: string; path: string }) {
  return (
    <span className="inline-flex max-w-full items-baseline gap-3 font-mono text-sm">
      <MethodTag method={method} />
      <span className="wrap-anywhere">{path}</span>
    </span>
  );
}
