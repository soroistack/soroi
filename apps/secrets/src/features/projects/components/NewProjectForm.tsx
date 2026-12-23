import { useState } from "react";
import { Button, cn, inputClasses, Modal } from "@soroi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { createVault } from "~/features/keys/account-client";
import { VaultGate } from "~/features/keys/components/VaultGate";
import { currentKeys } from "~/features/keys/keys-store";

// New projects are end-to-end vaults, so creating one needs the unlocked keys.
export function NewProjectForm() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [needsUnlock, setNeedsUnlock] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function create() {
    const unlocked = currentKeys();
    if (!unlocked) {
      setNeedsUnlock(true);
      return;
    }
    setPending(true);
    setError(null);
    try {
      const { id } = await createVault(unlocked.keys, { kind: "team", name });
      await queryClient.invalidateQueries();
      await navigate({ to: "/p/$projectId", params: { projectId: id } });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Creating failed.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      className="flex flex-wrap items-start gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void create();
      }}
    >
      <input
        value={name}
        onChange={(event) => setName(event.target.value)}
        required
        maxLength={60}
        placeholder="New project, e.g. Shop backend"
        aria-label="Project name"
        className={cn(inputClasses, "h-10 max-w-sm flex-1")}
      />
      <Button type="submit" loading={pending}>
        <Plus />
        Create project
      </Button>
      {error ? <p className="text-danger w-full text-sm">{error}</p> : null}
      {needsUnlock ? (
        <Modal
          title="Unlock to create a project"
          onClose={() => setNeedsUnlock(false)}
        >
          <VaultGate>
            {() => (
              <div className="flex flex-col gap-4">
                <p className="text-fg-muted text-sm">
                  Unlocked. The project gets its own key.
                </p>
                <Button
                  variant="primary"
                  onClick={() => {
                    setNeedsUnlock(false);
                    void create();
                  }}
                >
                  Create {name}
                </Button>
              </div>
            )}
          </VaultGate>
        </Modal>
      ) : null}
    </form>
  );
}
