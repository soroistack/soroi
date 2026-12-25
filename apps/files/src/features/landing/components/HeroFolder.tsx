import type { HeroScene } from "~/features/landing/hero-script";
import { Button, cn, inputClasses } from "@soroi/ui";
import { Check, Copy, Upload } from "lucide-react";
import { FileRow } from "~/features/landing/components/FileRow";
import { HeroPapers } from "~/features/landing/components/HeroPapers";
import {
  addedFiles,
  DEMO_TOKEN,
  linkUrl,
  sentFiles,
} from "~/features/landing/demo-files";

const nothing = () => undefined;

// Mari's folder: it drops into the drawer, gets a link, and fills up with the carpenter's files.
export function HeroFolder({ scene }: { scene: HeroScene }) {
  return (
    <div className="files-drawer">
      <span aria-hidden className="files-behind" data-place="back">
        <span className="files-tab">Taxes 2026</span>
      </span>
      <span aria-hidden className="files-behind" data-place="middle">
        <span className="files-tab">Budget</span>
      </span>
      <div data-lifted={!scene.dropped || undefined} className="files-kitchen">
        <div className="files-back rounded-panel">
          <span data-sheet="hub" className="files-tab">
            Kitchen
          </span>
        </div>
        <HeroPapers returned={scene.returned} />
        <div className="files-front rounded-panel relative flex flex-col gap-4 p-3 sm:p-5">
          <ul className="flex flex-col">
            {sentFiles.map((file, i) => (
              <li key={file.name}>
                <FileRow
                  file={file}
                  state={scene.uploaded > i ? "done" : "waiting"}
                />
              </li>
            ))}
            {addedFiles.map((file, i) => (
              <li key={file.name}>
                <FileRow
                  file={file}
                  state={scene.returned > i ? "done" : "hidden"}
                />
              </li>
            ))}
          </ul>
          <div
            data-shown={scene.link !== "hidden" || undefined}
            className="files-link bg-surface rounded-control grid grid-cols-1 gap-2 p-3 sm:grid-cols-2"
          >
            <select
              aria-label="Link access"
              value={scene.link === "edit" ? "edit" : "off"}
              onChange={nothing}
              className={cn(
                inputClasses,
                "bg-surface [&_option]:bg-surface [&_option]:text-fg h-10",
              )}
            >
              <option value="off">Off: only you</option>
              <option value="edit">
                Anyone with the link can view and add files
              </option>
            </select>
            <div
              data-link="visitor"
              data-on={scene.link === "edit" || undefined}
              className="files-url flex gap-2"
            >
              <span
                className={cn(
                  inputClasses,
                  "flex h-10 flex-1 items-center font-mono",
                )}
              >
                <span className="truncate">{linkUrl(DEMO_TOKEN)}</span>
              </span>
              <Button className={cn(scene.copied && "bg-accent/15")}>
                {scene.copied ? <Check /> : <Copy />}
                Copy
              </Button>
            </div>
          </div>
          <span className="files-drop bg-surface shadow-menu rounded-control text-accent flex items-center gap-2 px-4 py-2 text-sm font-medium whitespace-nowrap">
            <Upload className="size-4" />
            Drop to upload into My files
          </span>
        </div>
      </div>
    </div>
  );
}
