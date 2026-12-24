import type { State } from "~/features/issues/use-board-data";
import type { StateKind } from "~/features/workspaces/workspaces";
import { useState } from "react";
import { ConfirmDialog } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { StateIcon } from "~/features/issues/components/StateIcon";
import { SettingsSection } from "~/features/workspaces/components/SettingsSection";
import { StatusRow } from "~/features/workspaces/components/StatusRow";
import { stateKindLabels, stateKinds } from "~/features/workspaces/workspaces";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { FormError } from "~/ui/FormError";
import { Icon } from "~/ui/Icon";
import { panel } from "~/ui/panel";
import { TextInput } from "~/ui/TextInput";

export function StatusSettings({
  states,
  manage,
  onChange,
}: {
  states: State[];
  manage: boolean;
  onChange: () => Promise<unknown>;
}) {
  const trpc = useTRPC();
  const opts = { onSuccess: onChange };
  const create = useMutation(trpc.workspaces.createState.mutationOptions(opts));
  const update = useMutation(trpc.workspaces.updateState.mutationOptions(opts));
  const move = useMutation(trpc.workspaces.moveState.mutationOptions(opts));
  const remove = useMutation(trpc.workspaces.deleteState.mutationOptions(opts));
  const [adding, setAdding] = useState<StateKind | null>(null);
  const [name, setName] = useState("");
  const [deleting, setDeleting] = useState<{
    state: State;
    next: State;
  } | null>(null);
  const error = [create, update, move, remove].find((m) => m.error)?.error;

  return (
    <SettingsSection
      title="Statuses"
      description="Statuses are the board columns, in groups. Canceled ones stay off the board. Admins can change them."
    >
      {stateKinds.map((kind) => {
        const group = states.filter((s) => s.kind === kind);
        const tone = group.at(-1)?.tone ?? "gray";
        return (
          <div key={kind} className="flex flex-col gap-1.5">
            <div className="flex h-7 items-center justify-between px-1">
              <h3 className="text-fg-subtle text-xs font-medium">
                {stateKindLabels[kind]}
              </h3>
              {manage && (
                <button
                  type="button"
                  aria-label={`Add a ${stateKindLabels[kind].toLowerCase()} status`}
                  onClick={() => {
                    setAdding(kind);
                    setName("");
                  }}
                  className="rounded-chip text-fg-subtle hover:bg-raised hover:text-fg grid size-7 cursor-pointer place-items-center transition-colors"
                >
                  <Icon name="plus" className="size-3.5" />
                </button>
              )}
            </div>
            <ul className={`${panel} py-1`}>
              {group.map((s, i) => (
                <StatusRow
                  key={`${s.id}:${s.name}`}
                  state={s}
                  manage={manage}
                  first={i === 0}
                  last={i === group.length - 1}
                  onSave={(change) => update.mutate({ id: s.id, ...change })}
                  onMove={(direction) => move.mutate({ id: s.id, direction })}
                  onDelete={() => {
                    const next = group.find((other) => other.id !== s.id);
                    if (next) setDeleting({ state: s, next });
                  }}
                />
              ))}
              {group.length === 0 && adding !== kind && (
                <li className="text-fg-subtle px-4 py-2.5 text-sm">
                  Added with the first bug report or idea of a user.
                </li>
              )}
              {adding === kind && (
                <li>
                  <form
                    className="flex items-center gap-2 px-2.5 py-1"
                    onSubmit={(e) => {
                      e.preventDefault();
                      create.mutate(
                        { name, kind, tone },
                        { onSuccess: () => setAdding(null) },
                      );
                    }}
                  >
                    <span className="grid size-7 place-items-center">
                      <StateIcon kind={kind} tone={tone} />
                    </span>
                    <TextInput
                      autoFocus
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") setAdding(null);
                      }}
                      placeholder="Status name"
                      aria-label="Status name"
                      maxLength={32}
                      required
                    />
                    <Button type="submit" disabled={create.isPending}>
                      Add
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setAdding(null)}
                    >
                      Cancel
                    </Button>
                  </form>
                </li>
              )}
            </ul>
          </div>
        );
      })}
      <FormError message={error?.message ?? ""} />
      {deleting && (
        <ConfirmDialog
          title={`Delete ${deleting.state.name}?`}
          confirmLabel="Delete status"
          onConfirm={() => remove.mutate({ id: deleting.state.id })}
          onClose={() => setDeleting(null)}
        >
          Its issues move to {deleting.next.name}.
        </ConfirmDialog>
      )}
    </SettingsSection>
  );
}
