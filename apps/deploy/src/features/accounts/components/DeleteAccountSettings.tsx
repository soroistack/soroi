import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";

export function DeleteAccountSettings() {
  return (
    <Card
      title="Delete account"
      description="Account deletion arrives with billing. Until then, write to support and we delete it for you."
    >
      <Button variant="danger" className="self-start" disabled>
        Delete account
      </Button>
    </Card>
  );
}
