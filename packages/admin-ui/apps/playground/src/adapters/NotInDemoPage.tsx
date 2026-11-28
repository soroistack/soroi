import { Button, EmptyState, Page } from "@kaarel/admin-ui";
import { Construction } from "lucide-react";

export function NotInDemoPage() {
  return (
    <Page>
      <EmptyState
        icon={Construction}
        title="Not in the demo"
        description="This page exists only as a nav item. The playground builds the designed screens."
        action={<Button href="/">Go to dashboard</Button>}
      />
    </Page>
  );
}
