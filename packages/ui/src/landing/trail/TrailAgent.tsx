import type { ComponentType, ReactNode } from "react";
import { useContext, useRef } from "react";
import { appLogos, MCP_URL, suiteApp, suiteApps } from "@soroi/suite";
import { Check } from "lucide-react";

import { InstallCommand } from "../InstallCommand";
import { LandingAppContext } from "../landing-app-context";
import { agentTasks } from "./agent-tasks";
import { TrailLink } from "./TrailLink";
import { TrailPage } from "./TrailPage";
import { TrailReplay } from "./TrailReplay";
import { useFrames } from "./use-frames";

const CALL_MS = 1100;
const connectedApps = suiteApps.filter((app) => app.id !== "account");

export function TrailAgent({
  back,
  side,
  sheet,
  children,
}: {
  back: string;
  side: "left" | "right";
  sheet: ComponentType<{ className?: string; children?: ReactNode }>;
  children?: ReactNode;
}) {
  const app = useContext(LandingAppContext);
  if (!app || app === "mail") return null;
  const task = agentTasks[app];
  return (
    <TrailPage
      id="mcp"
      title="Your AI agent"
      sheet={sheet}
      back={{ id: "app", label: back }}
      side={side}
      text={`Soroi is AI-native: every app is also a set of tools for your own AI agent, over MCP. Connect it one time and it works in all of them. In ${suiteApp(app).name} ${task.can} You choose what it may read and change in each app.`}
      next={
        <>
          What is new is under <TrailLink to="changes">Changes</TrailLink>
        </>
      }
    >
      {children}
      <AgentDemo key={app} task={task} />
    </TrailPage>
  );
}

function AgentDemo({ task }: { task: (typeof agentTasks)[keyof typeof agentTasks] }) {
  const stage = useRef<HTMLDivElement>(null);
  const frames = [{ ms: 900 }, ...task.calls.map(() => ({ ms: CALL_MS })), { ms: 0 }];
  const film = useFrames({ frames, still: frames.length - 1, loop: false, stage });
  const ended = film.index === frames.length - 1;
  const called = new Set(task.calls.slice(0, film.index).map((call) => call.app));
  return (
    <div className="flex flex-col gap-4">
      <div ref={stage} className="trail-agent rounded-panel flex flex-col gap-5 p-5 font-mono text-sm leading-6 sm:p-6">
        <p className="flex gap-3">
          <span aria-hidden className="trail-agent-mark">
            &gt;
          </span>
          {task.ask}
        </p>
        <ul className="flex flex-col gap-3">
          {task.calls.map((call, index) => (
            <li key={index} data-out={index < film.index || undefined} className="trail-agent-line flex gap-3">
              <img src={appLogos[call.app]} alt="" className="mt-0.5 size-5 shrink-0 rounded-sm" />
              <span className="flex min-w-0 flex-1 flex-wrap justify-between gap-x-4">
                <span className="trail-agent-tool">
                  {call.app}_{call.tool}
                </span>
                <span>{call.did}</span>
              </span>
            </li>
          ))}
        </ul>
        <p data-out={ended || undefined} className="trail-agent-line flex gap-3">
          <Check aria-hidden className="trail-agent-mark mt-1 size-4 shrink-0" />
          {task.answer}
        </p>
      </div>
      <p className="text-fg-muted">One connection opens all {connectedApps.length} apps.</p>
      <ul className="trail-agent-apps flex flex-wrap gap-2">
        {connectedApps.map(({ id }) => (
          <li key={id} data-on={ended || called.has(id) || undefined}>
            <img src={appLogos[id]} alt={suiteApp(id).name} title={suiteApp(id).name} className="size-7 rounded-md" />
          </li>
        ))}
      </ul>
      <TrailReplay film={film} again="Ask again" />
      <InstallCommand system="Connect Claude Code" command={`claude mcp add --transport http --scope user soroi ${MCP_URL}`} />
      <p className="text-fg-muted">
        For another agent, add <span className="font-mono text-sm">{MCP_URL}</span> as an MCP server.
      </p>
    </div>
  );
}
