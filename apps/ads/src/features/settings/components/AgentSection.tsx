import { Button, buttonVariants } from "@soroi/ui";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { accountUrl } from "~/platform/account-links";

const PROMPTS = [
  "Look at my Soroi Ads campaigns for the last 30 days. Which ones should get more budget and which less? Propose the changes.",
  "Pause the Soroi Ads campaigns whose cost per result is over twice the average, and tell me why for each.",
  "Make an ad in Soroi Ads from my newest Soroi Posts post, in the campaign that fits it best.",
  "Find my best liked Facebook or Instagram post of the last two weeks and propose a 7 day boost for it.",
];

// Ads has no AI of its own. The person's agent reads and proposes over the Soroi MCP.
export function AgentSection() {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="font-medium">Your agent</h2>
        <p className="text-fg-muted text-sm">
          Your agent reads campaigns and proposes changes over the Soroi MCP.
          Its changes wait under Changes until someone approves them.
        </p>
      </div>
      <ul className="rounded-panel bg-surface divide-line divide-y">
        {PROMPTS.map((prompt) => (
          <li key={prompt} className="flex items-start gap-3 px-5 py-3">
            <p className="flex-1 text-sm">{prompt}</p>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Copy the prompt"
              onClick={() => {
                void navigator.clipboard.writeText(prompt);
                toast.success("Copied. Paste it into your agent.");
              }}
            >
              <Copy />
            </Button>
          </li>
        ))}
      </ul>
      <a
        href={accountUrl("/agents")}
        className={buttonVariants({ variant: "secondary", className: "w-fit" })}
      >
        Connect an agent
      </a>
    </section>
  );
}
