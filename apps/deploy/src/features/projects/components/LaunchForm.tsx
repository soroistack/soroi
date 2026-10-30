import type {
  LaunchFormErrors,
  LaunchFormState,
} from "~/features/projects/components/launch-form";
import type { LaunchOptions } from "~/features/projects/server/service";
import { useCallback } from "react";
import { PostgresChoice } from "~/features/app-databases/components/PostgresChoice";
import { RepoPicker } from "~/features/apps/components/RepoPicker";
import { formatCents } from "~/features/billing/format-money";
import { DomainAvailability } from "~/features/domains/components/DomainAvailability";
import { DomainContactDialog } from "~/features/domains/components/DomainContactDialog";
import { ChoiceGroup } from "~/features/projects/components/ChoiceGroup";
import { ExtraToggle } from "~/features/projects/components/ExtraToggle";
import { databaseKindOf } from "~/features/projects/components/launch-form";
import {
  PROJECT_SIZE_NAMES,
  PROJECT_SIZES,
  STORAGE_SIZES_GB,
} from "~/features/projects/projects";
import { AddSshKeyDialog } from "~/features/ssh-keys/components/AddSshKeyDialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Select } from "~/ui/Select";

interface LaunchFormProps {
  state: LaunchFormState;
  onChange: (next: LaunchFormState) => void;
  errors: LaunchFormErrors;
  options: LaunchOptions;
  location: LaunchOptions["locations"][number];
  onLocationChange: (code: string) => void;
  hasSshKey: boolean;
  // Separate from onChange: the repo picker sets defaults from an effect.
  onAppChange: (app: LaunchFormState["app"]) => void;
}

// The few choices a project needs. Everything else has a default.
export function LaunchForm({
  state,
  onChange,
  errors,
  options,
  location,
  onLocationChange,
  hasSshKey,
  onAppChange,
}: LaunchFormProps) {
  const set = (patch: Partial<LaunchFormState>) =>
    onChange({ ...state, ...patch });
  const setApp = useCallback(
    (app: LaunchFormState["app"]) => onAppChange(app),
    [onAppChange],
  );
  const disk = location.storage.find(
    (entry) => String(entry.sizeGb) === state.storageGb,
  );

  return (
    <div className="flex flex-col gap-6">
      <Field
        label="Project name"
        hint="Lowercase letters, digits and hyphens. The server gets this name."
        error={errors.name}
      >
        <Input
          mono
          autoFocus
          placeholder="pilot-shop"
          value={state.name}
          onChange={(event) => set({ name: event.target.value })}
        />
      </Field>

      <div className="flex flex-col gap-1.5">
        <span className="text-fg text-sm font-medium">Size</span>
        <ChoiceGroup
          id="launch-size"
          label="Size"
          value={state.size}
          onChange={(size) => set({ size })}
          choices={PROJECT_SIZE_NAMES.map((name) => {
            const server = location.sizes.find(
              (entry) => entry.size === name,
            )?.server;
            return {
              value: name,
              label: PROJECT_SIZES[name].label,
              detail: server
                ? `${server.cores} vCPU · ${server.memoryGb} GB · ${formatCents(server.monthlyCents)}`
                : "Not here",
              disabled: !server,
            };
          })}
        />
        <p className="text-fg-subtle text-[0.8125rem]">
          {PROJECT_SIZES[state.size].hint}. Ubuntu, daily backups and SSH access
          are included.
        </p>
      </div>

      <Field
        label="Location"
        hint="Picked from your time zone. Choose the one nearest to your users."
      >
        <Select
          value={location.code}
          onValueChange={onLocationChange}
          items={options.locations.map((entry) => ({
            value: entry.code,
            label: `${entry.city}, ${entry.country}`,
            detail: entry.code,
          }))}
        />
      </Field>

      <div className="flex flex-col">
        <span className="text-fg text-sm font-medium">Extras</span>
        <ExtraToggle
          title="Database"
          description="Postgres with backups. Only your server can reach it."
          checked={state.database}
          onCheckedChange={(database) => set({ database })}
          monthlyCents={
            databaseKindOf(state) === "shared"
              ? 0
              : (location.database?.monthlyCents ?? null)
          }
          unavailable={`Dedicated databases are not available in ${location.city} yet. Turn on "Deploy from a repo" for a free one on the server.`}
        >
          <PostgresChoice
            id="launch-postgres"
            value={databaseKindOf(state)}
            onChange={(databaseKind) => set({ databaseKind })}
            dedicatedCents={location.database?.monthlyCents ?? null}
            sharedOff={
              state.appOn
                ? undefined
                : 'A database on the server belongs to an app. Turn on "Deploy from a repo" to use it.'
            }
          />
        </ExtraToggle>
        <ExtraToggle
          title="Domain"
          description="Buy a new domain or use one you own. Orbit points it and www at the server."
          checked={state.domainOn}
          onCheckedChange={(domainOn) => set({ domainOn })}
          monthlyCents={0}
          priceNote={state.domainMode === "buy" ? "Yearly" : undefined}
        >
          <div className="flex flex-col gap-3">
            <ChoiceGroup
              label="Domain"
              id="launch-domain-mode"
              value={state.domainMode}
              onChange={(domainMode) => set({ domainMode })}
              choices={[
                {
                  value: "buy",
                  label: "Buy a new domain",
                  detail: "Paid once now, renews yearly",
                },
                {
                  value: "own",
                  label: "Use one I own",
                  detail: "You set the nameservers",
                },
              ]}
            />
            <Field label="Domain name" error={errors.domain}>
              <Input
                mono
                placeholder={
                  state.domainMode === "buy"
                    ? "combobulator.app"
                    : "example.com"
                }
                value={state.domain}
                onChange={(event) => set({ domain: event.target.value })}
              />
            </Field>
            {state.domainMode === "buy" ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <DomainAvailability domain={state.domain} />
                <DomainContactDialog
                  tlds={[state.domain.trim().split(".").at(-1) ?? ""]}
                />
              </div>
            ) : null}
          </div>
        </ExtraToggle>
        <ExtraToggle
          title="Deploy from a repo"
          description="Build a GitHub or GitLab repo on the server and deploy every push."
          checked={state.appOn}
          onCheckedChange={(appOn) => set({ appOn })}
          monthlyCents={0}
        >
          <div className="flex flex-col gap-4">
            <RepoPicker
              value={state.app}
              onChange={setApp}
              error={errors.app}
            />
            <Field
              label="Port"
              hint="Your app listens on it. Orbit sets PORT."
              error={errors.appPort}
              className="max-w-48"
            >
              <Input
                mono
                inputMode="numeric"
                value={state.appPort}
                onChange={(event) => set({ appPort: event.target.value })}
              />
            </Field>
          </div>
        </ExtraToggle>
        <ExtraToggle
          title="Extra storage"
          description="A disk for your files, mounted under /mnt on the server."
          checked={state.storageOn}
          onCheckedChange={(storageOn) => set({ storageOn })}
          monthlyCents={disk?.monthlyCents ?? null}
        >
          <ChoiceGroup
            id="launch-storage"
            label="Extra storage size"
            value={state.storageGb}
            onChange={(storageGb) => set({ storageGb })}
            choices={STORAGE_SIZES_GB.map((gb) => ({
              value: String(gb),
              label: `${gb} GB`,
            }))}
          />
        </ExtraToggle>
      </div>

      {hasSshKey ? null : (
        <div className="border-flare/30 bg-flare/8 rounded-control flex flex-wrap items-center justify-between gap-3 border px-4 py-3">
          <p className="text-fg max-w-[52ch] text-sm">
            Add your SSH key first. It is how you log in to the server: Orbit
            never sets a root password.
          </p>
          <AddSshKeyDialog variant="secondary" />
        </div>
      )}
    </div>
  );
}
