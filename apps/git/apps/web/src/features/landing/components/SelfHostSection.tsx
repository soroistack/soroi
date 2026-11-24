import { CommandBlock } from "~/features/landing/components/CommandBlock";

function megabytes(bytes?: number) {
  return bytes ? `${Math.round(bytes / 1e6)} MB` : "";
}

interface Props {
  baseUrl: string;
  sourceUrl: string;
  binary: { url: string; platform: string; size: number };
}

export function SelfHostSection({ baseUrl, binary, sourceUrl }: Props) {
  return (
    <section id="self-host" className="border-line scroll-mt-20 border-t pt-16">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[2fr_3fr]">
        <div>
          <h2 className="font-display text-2xl font-medium tracking-tight sm:text-3xl">
            Host it yourself
          </h2>
          <p className="text-fg-muted mt-4 max-w-md leading-7">
            The same program runs this site. Your copy keeps the database,
            repositories and SSH key in one folder, so a backup is a copy of
            that folder.
          </p>
          <p className="text-fg-muted mt-3 max-w-md leading-7">
            Open the address it prints and create the first account. That
            account becomes the admin.
          </p>
        </div>
        <div className="min-w-0 space-y-8">
          <div>
            <h3 className="font-medium">Download and run</h3>
            <p className="text-fg-muted mt-1 mb-3 text-sm">
              One file for{" "}
              <span className="font-mono text-xs">{binary.platform}</span>
              {binary.size ? `, ${megabytes(binary.size)}` : ""}. It needs git
              2.40 or newer on the server.
            </p>
            <CommandBlock
              lines={[
                `curl -fLo plaingit ${baseUrl}${binary.url}`,
                "chmod +x plaingit",
                "./plaingit serve --data ./data --url http://localhost:3000",
              ]}
            />
          </div>
          {sourceUrl && (
            <div>
              <h3 className="font-medium">Run it with Docker</h3>
              <p className="text-fg-muted mt-1 mb-3 text-sm">
                Builds from source and keeps the data in ./data next to the
                compose file.
              </p>
              <CommandBlock
                lines={[
                  `git clone ${sourceUrl} plaingit`,
                  "cd plaingit",
                  "docker compose up -d",
                ]}
              />
            </div>
          )}
          <p className="text-fg-muted text-sm break-words">
            Behind a domain, start it with{" "}
            <code className="text-fg font-mono text-xs">
              --url https://git.example.com
            </code>{" "}
            so clone addresses use it. Run{" "}
            <code className="text-fg font-mono text-xs">
              ./plaingit serve -h
            </code>{" "}
            for SSH, sign-up and OIDC options.
          </p>
        </div>
      </div>
    </section>
  );
}
