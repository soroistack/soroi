// The typography plugin reads its colors from --tw-prose-* variables. They point at the theme tokens, so light and dark need no prose-invert.
const prose =
  "prose prose-sm max-w-none text-fg [overflow-wrap:anywhere] " +
  "[--tw-prose-body:var(--fg)] [--tw-prose-headings:var(--fg)] [--tw-prose-lead:var(--fg-muted)] [--tw-prose-links:var(--accent)] " +
  "[--tw-prose-bold:var(--fg)] [--tw-prose-counters:var(--fg-subtle)] [--tw-prose-bullets:var(--fg-subtle)] [--tw-prose-hr:var(--line)] " +
  "[--tw-prose-quotes:var(--fg-muted)] [--tw-prose-quote-borders:var(--line-strong)] [--tw-prose-captions:var(--fg-subtle)] " +
  "[--tw-prose-kbd:var(--fg)] [--tw-prose-code:var(--fg)] [--tw-prose-pre-code:var(--fg)] [--tw-prose-pre-bg:var(--raised)] " +
  "[--tw-prose-th-borders:var(--line-strong)] [--tw-prose-td-borders:var(--line)] " +
  "prose-headings:font-semibold prose-h1:border-b prose-h1:border-line prose-h1:pb-2 prose-h1:font-display prose-h1:text-2xl prose-h1:font-medium prose-h1:tracking-tight " +
  "prose-h2:border-b prose-h2:border-line prose-h2:pb-1.5 prose-a:font-normal prose-a:underline-offset-3 prose-a:no-underline hover:prose-a:underline " +
  "prose-code:rounded-chip prose-code:border prose-code:border-line prose-code:bg-raised prose-code:px-1 prose-code:py-0.5 prose-code:font-normal prose-code:before:content-none prose-code:after:content-none " +
  "prose-pre:rounded-control prose-pre:border prose-pre:border-line prose-pre:text-xs prose-pre:leading-5 [&_pre_code]:[font-size:inherit] [&_pre_code]:border-0 [&_pre_code]:bg-transparent [&_pre_code]:p-0 " +
  "prose-blockquote:border-l-2 prose-blockquote:font-normal prose-blockquote:not-italic [&_blockquote_p]:before:content-none [&_blockquote_p]:after:content-none " +
  "prose-img:rounded-control prose-th:bg-raised prose-th:px-3 prose-td:px-3 [&>:first-child]:mt-0 [&>:last-child]:mb-0";

export function Markdown({
  html,
  className = "",
}: {
  html: string;
  className?: string;
}) {
  return (
    <div
      className={`${prose} ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
