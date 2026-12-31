import { appUrl } from "@soroi/suite/urls";
import { buttonVariants } from "@soroi/ui";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { CodeField } from "~/ui/CodeField";
import { Section } from "~/ui/Section";

const PROMPT =
  "Look at the e-mails in Soroi Send that bounced or were reported as spam this week. Tell me who did not get what, and what I should fix.";

export function AgentSection() {
  return (
    <Section
      title="Your agent"
      text="Send has no AI of its own. Your own agent can read the log and check domains, once you give it access in Soroi Account."
    >
      <CodeField label="Prompt" value={PROMPT} />
      <a
        href={appUrl("account", SOROI_DOMAIN, "/agents")}
        className={buttonVariants({ size: "sm", className: "self-start" })}
      >
        Agent access in Soroi Account
      </a>
    </Section>
  );
}
