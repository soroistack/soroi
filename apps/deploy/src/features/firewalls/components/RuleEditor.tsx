import type { RuleDraft } from "~/features/firewalls/rule-drafts";
import { Plus, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import {
  FIREWALL_DIRECTIONS,
  FIREWALL_PROTOCOLS,
  protocolHasPorts,
  RULE_PRESETS,
} from "~/features/firewalls/firewalls";
import { checkDrafts, ruleToDraft } from "~/features/firewalls/rule-drafts";
import { useT } from "~/features/i18n/use-t";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { IconButton } from "~/ui/IconButton";
import { Input } from "~/ui/Input";
import { listItem, spring } from "~/ui/motion-presets";
import { Select } from "~/ui/Select";

interface RuleEditorProps {
  rules: RuleDraft[];
  onChange: (rules: RuleDraft[]) => void;
  // Shows row errors after the first submit or edit.
  showErrors: boolean;
}

const DIRECTION_LABELS = {
  in: "firewalls.ruleEditor.inbound",
  out: "firewalls.ruleEditor.outbound",
} as const;

// Rows of firewall rules with presets. Rows add and leave with a layout animation.
export function RuleEditor({ rules, onChange, showErrors }: RuleEditorProps) {
  const t = useT();
  const { rows, listError } = checkDrafts(rules);

  function update(key: string, patch: Partial<RuleDraft>) {
    onChange(
      rules.map((rule) => (rule.key === key ? { ...rule, ...patch } : rule)),
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-fg-muted text-sm">
          {t("firewalls.ruleEditor.presets")}
        </span>
        {RULE_PRESETS.map((preset) => (
          <Button
            key={preset.key}
            size="sm"
            variant="ghost"
            onClick={() =>
              onChange([...rules, ...preset.rules.map(ruleToDraft)])
            }
          >
            <Plus />
            {preset.key === "postgres"
              ? t("firewalls.ruleEditor.postgresPreset")
              : preset.key === "ping"
                ? t("firewalls.ruleEditor.pingPreset")
                : preset.label}
          </Button>
        ))}
      </div>

      <motion.ul layout className="flex flex-col gap-2">
        <AnimatePresence initial={false}>
          {rules.map((rule, index) => {
            const error = showErrors ? rows[index] : null;
            const ports = protocolHasPorts(rule.protocol);
            return (
              <motion.li
                key={rule.key}
                layout
                variants={listItem}
                initial="hidden"
                animate="visible"
                exit="exit"
                transition={spring.snappy}
                className="border-line bg-raised/40 rounded-control flex flex-col gap-2 border p-3"
              >
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-[8rem_7rem_8rem_minmax(0,1fr)_auto]">
                  <Select
                    items={FIREWALL_DIRECTIONS.map((value) => ({
                      value,
                      label: t(DIRECTION_LABELS[value]),
                    }))}
                    value={rule.direction}
                    onValueChange={(direction) =>
                      update(rule.key, { direction })
                    }
                  />
                  <Select
                    items={FIREWALL_PROTOCOLS.map((value) => ({
                      value,
                      label: value.toUpperCase(),
                    }))}
                    value={rule.protocol}
                    onValueChange={(protocol) =>
                      update(rule.key, {
                        protocol,
                        port: protocolHasPorts(protocol) ? rule.port : "",
                      })
                    }
                  />
                  <Input
                    aria-label={t("firewalls.ruleEditor.rulePort", {
                      n: index + 1,
                    })}
                    mono
                    autoComplete="off"
                    spellCheck={false}
                    placeholder={
                      ports
                        ? t("firewalls.ruleEditor.portsPlaceholder")
                        : t("firewalls.ruleEditor.noPorts")
                    }
                    disabled={!ports}
                    value={rule.port}
                    onChange={(event) =>
                      update(rule.key, { port: event.target.value })
                    }
                  />
                  <Input
                    aria-label={
                      rule.direction === "in"
                        ? t("firewalls.ruleEditor.ruleSources", {
                            n: index + 1,
                          })
                        : t("firewalls.ruleEditor.ruleDestinations", {
                            n: index + 1,
                          })
                    }
                    mono
                    autoComplete="off"
                    spellCheck={false}
                    className="col-span-2 sm:col-span-1"
                    placeholder={
                      rule.direction === "in"
                        ? t("firewalls.ruleEditor.from000")
                        : t("firewalls.ruleEditor.to000")
                    }
                    value={rule.ips}
                    onChange={(event) =>
                      update(rule.key, { ips: event.target.value })
                    }
                  />
                  <IconButton
                    size="sm"
                    className="self-center justify-self-end"
                    label={t("firewalls.ruleEditor.removeRule", {
                      n: index + 1,
                    })}
                    icon={<X />}
                    onClick={() =>
                      onChange(rules.filter((entry) => entry.key !== rule.key))
                    }
                  />
                </div>
                <Input
                  aria-label={t("firewalls.ruleEditor.ruleDescription", {
                    n: index + 1,
                  })}
                  autoComplete="off"
                  placeholder={t("firewalls.ruleEditor.descriptionOptional")}
                  value={rule.description}
                  onChange={(event) =>
                    update(rule.key, { description: event.target.value })
                  }
                />
                {error ? (
                  <p className="text-danger text-sm" role="alert">
                    {error}
                  </p>
                ) : null}
              </motion.li>
            );
          })}
        </AnimatePresence>
      </motion.ul>

      {rules.length === 0 ? (
        <p className="text-fg-muted text-sm">
          {t("firewalls.ruleEditor.noRulesAServer")}
        </p>
      ) : null}

      <div>
        <Button
          size="sm"
          onClick={() =>
            onChange([
              ...rules,
              ruleToDraft({
                direction: "in",
                protocol: "tcp",
                port: "",
                ips: ["0.0.0.0/0", "::/0"],
              }),
            ])
          }
        >
          <Plus />
          {t("firewalls.ruleEditor.addRule")}
        </Button>
      </div>

      {showErrors && listError ? <Alert>{listError}</Alert> : null}
    </div>
  );
}
