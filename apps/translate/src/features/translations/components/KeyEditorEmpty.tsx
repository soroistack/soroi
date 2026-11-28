import { Kbd } from "~/ui/Kbd";

export function KeyEditorEmpty() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 px-8 py-12 text-center">
      <p className="text-fg-muted text-sm">
        Pick a key to edit its texts and see why they changed.
      </p>
      <dl className="text-caption text-fg-subtle grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 text-left">
        <dt className="flex gap-1">
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd>
        </dt>
        <dd>move between keys</dd>
        <dt>
          <Kbd>Enter</Kbd>
        </dt>
        <dd>edit the selected key</dd>
        <dt className="flex gap-1">
          <Kbd>Alt</Kbd>
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd>
        </dt>
        <dd>move between keys while editing</dd>
        <dt>
          <Kbd>Esc</Kbd>
        </dt>
        <dd>undo the field you are in</dd>
        <dt className="flex gap-1">
          <Kbd>⌘</Kbd>
          <Kbd>Enter</Kbd>
        </dt>
        <dd>save</dd>
      </dl>
    </div>
  );
}
