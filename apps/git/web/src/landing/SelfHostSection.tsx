import type { PageOf } from "../app/types";
import { CommandBlock } from "./CommandBlock";

function megabytes(bytes?: number) {
  return bytes ? `${Math.round(bytes / 1e6)} MB` : "";
}

export function SelfHostSection({ data }: { data: PageOf<"landing">["data"] }) {
  const { baseUrl, binary, sourceUrl } = data;
  return (
    <section id="self-host" className="scroll-mt-20 border-t border-line pt-16">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[2fr_3fr]">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Host it yourself</h2>
          <p className="mt-3 max-w-md text-base leading-7 text-muted">
            The same program runs this site. Your copy keeps the database, repositories and SSH key in one folder, so a backup is a copy of that
            folder. It idles at about 25 MB of memory.
          </p>
          <p className="mt-3 max-w-md text-base leading-7 text-muted">
            Open the address it prints and create the first account. That account becomes the admin.
          </p>
        </div>
        <div className="min-w-0 space-y-8">
          <div>
            <h3 className="font-medium">Download and run</h3>
            <p className="mt-1 mb-3 text-sm text-muted">
              One file for {binary.platform}
              {binary.size ? `, ${megabytes(binary.size)}` : ""}. It needs git 2.40 or newer on the server.
            </p>
            <CommandBlock
              lines={[`curl -fLo plaingit ${baseUrl}${binary.url}`, "chmod +x plaingit", "./plaingit serve --data ./data --url http://localhost:3000"]}
            />
          </div>
          {sourceUrl && (
            <div>
              <h3 className="font-medium">Run it with Docker</h3>
              <p className="mt-1 mb-3 text-sm text-muted">Builds from source and keeps the data in ./data next to the compose file.</p>
              <CommandBlock lines={[`git clone ${sourceUrl} plaingit`, "cd plaingit", "docker compose up -d"]} />
            </div>
          )}
          <p className="text-sm break-words text-muted">
            Behind a domain, start it with <code className="font-mono text-xs">--url https://git.example.com</code> so clone addresses use it. Run{" "}
            <code className="font-mono text-xs">./plaingit serve -h</code> for SSH, sign-up and OIDC options.
          </p>
        </div>
      </div>
    </section>
  );
}
