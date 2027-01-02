import type { AttachItem } from "@soroi/suite";
import type { AttachLimits } from "./attach-limits";
import { Suspense, useRef, useState, useTransition } from "react";
import { Search } from "lucide-react";
import { Button } from "../buttons/Button";
import { cn } from "../class-names";
import { inputClasses } from "../forms/input-classes";
import { Modal } from "../overlays/Modal";
import { listFromFiles } from "./attach-requests";
import { AttachList } from "./AttachList";

const SEARCH_DELAY_MS = 200;

/**
 * Picks files of Soroi Files the person may open. The app copies them: `onAttach` calls
 * `copyFromFiles` for each one and shows its own errors. The dialog closes when it is done.
 */
export function AttachDialog({
  limits,
  onAttach,
  onClose,
}: {
  limits: AttachLimits;
  onAttach: (files: AttachItem[]) => Promise<void> | void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [folder, setFolder] = useState<string | null>(null);
  const [listing, setListing] = useState(() => listFromFiles({}));
  const [picked, setPicked] = useState<AttachItem[]>([]);
  const [attaching, setAttaching] = useState(false);
  // The old list stays, dimmed, until the next one is here.
  const [loading, startLoading] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  function load(q: string, inFolder: string | null) {
    clearTimeout(timer.current);
    startLoading(() => setListing(listFromFiles(q ? { q } : inFolder ? { folder: inFolder } : {})));
  }

  function open(id: string | null) {
    setQuery("");
    setFolder(id);
    load("", id);
  }

  function search(text: string) {
    setQuery(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => load(text.trim(), folder), SEARCH_DELAY_MS);
  }

  return (
    <Modal title="Attach from Files" onClose={onClose}>
      <label className="relative flex items-center">
        <span className="sr-only">Search your files</span>
        <Search className="text-fg-subtle pointer-events-none absolute left-3 size-4" />
        <input
          autoFocus
          type="search"
          value={query}
          onChange={(event) => search(event.target.value)}
          // The dialog can sit inside a form.
          onKeyDown={(event) => {
            if (event.key === "Enter") event.preventDefault();
          }}
          placeholder="Search your files"
          className={cn(inputClasses, "h-10 pl-9 [&::-webkit-search-cancel-button]:appearance-none")}
        />
      </label>
      <div
        className={cn("-mx-2.5 h-80 overflow-y-auto transition-opacity duration-150", loading && "opacity-60")}
        aria-busy={loading}
      >
        <Suspense fallback={<p className="text-fg-subtle px-2.5 text-sm">Loading your files</p>}>
          <AttachList
            listing={listing}
            searching={query.trim() !== ""}
            limits={limits}
            picked={picked}
            onOpen={open}
            onPick={(item) =>
              setPicked((list) =>
                list.some((other) => other.id === item.id)
                  ? list.filter((other) => other.id !== item.id)
                  : [...list, item],
              )
            }
            onRetry={() => load(query.trim(), folder)}
          />
        </Suspense>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-fg-subtle text-caption">Attaching makes a copy. Sharing in Files stays the same.</p>
        <Button
          variant="primary"
          className="ml-auto"
          disabled={picked.length === 0 || attaching}
          onClick={async () => {
            setAttaching(true);
            await onAttach(picked);
            onClose();
          }}
        >
          {attaching ? "Attaching" : picked.length > 1 ? `Attach ${picked.length} files` : "Attach"}
        </Button>
      </div>
    </Modal>
  );
}
