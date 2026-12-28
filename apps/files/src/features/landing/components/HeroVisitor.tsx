import type { HeroScene } from "~/features/landing/hero-script";
import { FolderToolbar } from "~/features/browser/components/FolderToolbar";
import { FileRow } from "~/features/landing/components/FileRow";
import { LinkHeader } from "~/features/landing/components/LinkHeader";
import { addedFiles, sentFiles } from "~/features/landing/demo-files";

const nothing = () => undefined;

// The page the link opens for the carpenter: this folder and nothing around it.
export function HeroVisitor({ scene }: { scene: HeroScene }) {
  return (
    <div className="rounded-panel bg-surface shadow-menu flex flex-col gap-4 px-3 pt-4 pb-3 sm:px-5 sm:pb-5">
      <LinkHeader />
      <div
        data-pressed={scene.pressed || undefined}
        className="files-toolbar flex flex-col gap-3 px-3"
      >
        <p className="font-display text-title font-medium tracking-tight">
          Kitchen
        </p>
        <FolderToolbar onNewFolder={nothing} onFiles={nothing} />
      </div>
      <ul className="flex flex-col">
        {sentFiles.map((file) => (
          <li key={file.name}>
            <FileRow file={file} />
          </li>
        ))}
        {addedFiles.map((file, i) => (
          <li key={file.name}>
            <FileRow file={file} state={scene.added > i ? "done" : "hidden"} />
          </li>
        ))}
      </ul>
    </div>
  );
}
