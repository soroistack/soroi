import { useState } from "react";
import { appLogos, appUrl } from "@soroi/suite";
import { createEvaluator } from "~/features/formulas/evaluate";
import { budgetBook, BUDGET_TITLE } from "~/features/landing/demo-budget";
import { SharedGrid } from "~/features/shares/components/SharedGrid";
import { bookOf } from "~/features/workbooks/book";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

const tab = budgetBook.tabs[0]!;
const values = createEvaluator(bookOf(budgetBook.tabs)).tabValues(0);
const host = appUrl("sheets", SOROI_DOMAIN).replace(/^https?:\/\//, "");

function newShareId() {
  const bytes = crypto.getRandomValues(new Uint8Array(15));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_");
}

// The share switch of the app and what the person with the link sees.
export function LinkDemo() {
  const [shareId, setShareId] = useState("k7Qd2mVxR0uTz9LbWn4s");
  const [shared, setShared] = useState(true);
  const link = `${host.replace(/\/$/, "")}/v/${shareId}`;
  return (
    <div className="flex flex-col gap-5">
      <label className="flex cursor-pointer items-center gap-3 self-start py-2">
        <input
          type="checkbox"
          checked={shared}
          onChange={(event) => {
            if (event.target.checked) setShareId(newShareId());
            setShared(event.target.checked);
          }}
          className="accent-accent size-5"
        />
        <span className="font-medium">Public link</span>
      </label>
      <div className="sheets-frame flex flex-col">
        <div className="bg-cell-head flex h-11 items-center px-4">
          <span
            data-dead={!shared || undefined}
            className="sheets-link truncate font-mono text-xs"
          >
            {link}
          </span>
        </div>
        <div className="sheets-guest" data-shared={shared || undefined}>
          <div
            aria-hidden={!shared}
            inert={!shared}
            className="sheets-guest-page"
          >
            <div className="flex h-11 items-center gap-3 px-4">
              <img src={appLogos.sheets} alt="" className="size-5 rounded" />
              <span className="truncate font-medium">{BUDGET_TITLE}</span>
              <span className="text-fg-subtle text-caption ml-auto shrink-0">
                Read only
              </span>
            </div>
            <SharedGrid
              cells={tab.cells}
              colWidths={tab.colWidths}
              values={values}
            />
          </div>
          <p aria-live="polite" className="sheets-guest-gone">
            {shared ? "" : "Page not found"}
          </p>
        </div>
      </div>
    </div>
  );
}
