import { buttonVariants } from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { SetupCode } from "~/features/keys/components/SetupCode";
import { Page } from "~/ui/Page";
import { Section } from "~/ui/Section";

export function FirstSteps() {
  return (
    <Page
      title="Send your first e-mail"
      description="E-mails that your apps send show up here, with what happened to each one."
    >
      <Section
        title="Confirm a domain"
        text="Your apps send only from your own domains. Add one and set its DNS records."
      >
        <Link
          to="/domains"
          className={buttonVariants({
            variant: "primary",
            size: "sm",
            className: "self-start",
          })}
        >
          Domains
        </Link>
      </Section>
      <Section
        title="Make an API key"
        text="Give every app its own key, so you can revoke one without the others."
      >
        <Link
          to="/keys"
          className={buttonVariants({ size: "sm", className: "self-start" })}
        >
          API keys
        </Link>
      </Section>
      <Section
        title="Send"
        text="The API takes the same requests as Resend. An app that uses Resend changes only its base URL and key."
      >
        <SetupCode />
      </Section>
    </Page>
  );
}
