import type { KeyGroup } from "~/features/shortcuts/keys";
import { Modal } from "@soroi/ui";
import { focusOnOpen } from "~/features/shell/look";
import { KeyHint } from "~/features/shortcuts/components/KeyHint";
import { isAddressKey, KEY_IDS, keyInfo } from "~/features/shortcuts/keys";

const GROUPS = [...new Set<KeyGroup>(KEY_IDS.map((id) => keyInfo(id).group))];

export function KeyHelp({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Keys" onClose={onClose} wide>
      <div
        ref={focusOnOpen}
        tabIndex={-1}
        className="gap-x-10 text-sm outline-none sm:columns-2"
      >
        {GROUPS.map((group) => (
          <section key={group} className="mb-6 break-inside-avoid">
            <h3 className="text-fg-subtle text-caption pb-1.5">{group}</h3>
            <dl className="flex flex-col gap-1">
              {KEY_IDS.filter(
                (id) => keyInfo(id).group === group && !isAddressKey(id),
              ).map((id) => (
                <div key={id} className="flex items-baseline gap-3">
                  <dt className="min-w-0 flex-1 first-letter:uppercase">
                    {keyInfo(id).label}
                  </dt>
                  <dd className="text-fg-muted flex gap-3">
                    {keyInfo(id).keys.map((keys) => (
                      <KeyHint
                        key={keys}
                        keys={keys}
                        className="inline-flex opacity-100"
                      />
                    ))}
                  </dd>
                </div>
              ))}
              {group === "Go to" ? (
                <div className="flex items-baseline gap-3">
                  <dt className="min-w-0 flex-1">
                    All mail, then each address
                  </dt>
                  <dd className="text-fg-muted text-2xs font-mono">
                    1 to 9, 0
                  </dd>
                </div>
              ) : null}
            </dl>
          </section>
        ))}
      </div>
    </Modal>
  );
}
