import type { ReactNode } from "react";
import type { Outline } from "~/features/api-doc/outline";
import type { ReferenceBase } from "~/features/reference/reference-base";
import { AboutText } from "~/features/reference/components/AboutText";
import { CallLine } from "~/features/reference/components/CallLine";
import { ReferenceLink } from "~/features/reference/components/ReferenceLink";
import { SignInNote } from "~/features/reference/components/SignInNote";
import { CopyButton } from "~/ui/CopyButton";

const row =
  "hover:bg-raised rounded-control -mx-3 flex flex-col gap-0.5 px-3 py-2.5 transition-colors duration-150";

export function Overview({
  base,
  outline,
  footer,
}: {
  base: ReferenceBase;
  outline: Outline;
  footer?: ReactNode;
}) {
  return (
    <article className="flex max-w-3xl flex-col gap-10">
      <header className="flex flex-col gap-3">
        <h1 className="font-display text-title font-medium tracking-tight">
          {outline.name}
        </h1>
        {outline.about ? (
          <p className="text-fg-muted max-w-prose whitespace-pre-line">
            <AboutText text={outline.about} />
          </p>
        ) : null}
        {outline.servers.map((server) => (
          <p key={server.url} className="flex items-center gap-2 text-sm">
            {server.name ? (
              <span className="text-fg-muted">{server.name}</span>
            ) : null}
            <code className="font-mono text-sm wrap-anywhere">
              {server.url}
            </code>
            <CopyButton value={server.url} label="the address" />
          </p>
        ))}
      </header>
      <SignInNote headers={outline.headers} values={outline.values} />
      {outline.flows.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">Guides</h2>
          <ul>
            {outline.flows.map((flow) => (
              <li key={flow.id}>
                <ReferenceLink
                  base={base}
                  to={{ page: "guide", id: flow.id }}
                  className={row}
                >
                  <span className="font-medium">{flow.name}</span>
                  {flow.about ? (
                    <span className="text-fg-muted text-sm">{flow.about}</span>
                  ) : null}
                </ReferenceLink>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {outline.groups.map((group) => (
        <section key={group.name} className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">{group.name}</h2>
          <ul>
            {group.endpoints.map((item) => (
              <li key={item.key}>
                <ReferenceLink
                  base={base}
                  to={{ page: "endpoint", slug: item.slug }}
                  className={row}
                >
                  {item.name ? (
                    <span className="font-medium">{item.name}</span>
                  ) : null}
                  <span className={item.name ? "text-fg-muted" : undefined}>
                    <CallLine method={item.method} path={item.path} />
                  </span>
                </ReferenceLink>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {footer}
    </article>
  );
}
