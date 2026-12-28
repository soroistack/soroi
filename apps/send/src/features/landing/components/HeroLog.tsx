import type { HeroScene } from "~/features/landing/hero-script";
import { EmailSummary } from "~/features/emails/components/EmailSummary";
import { EventItem } from "~/features/emails/components/EventItem";
import { HeroRequest } from "~/features/landing/components/HeroRequest";
import { demoTime, earlier } from "~/features/landing/demo-mails";
import { heroMails } from "~/features/landing/hero-script";

const routes = ["grete", "shop", undefined];

// The request of the online shop on top, and the log of the app under it. New e-mails push the
// oldest ones out, so the log keeps its height.
export function HeroLog({ scene }: { scene: HeroScene }) {
  const rows = [
    ...heroMails
      .map((mail, index) => ({
        mail: { ...mail, status: scene.statuses[index]! },
        route: routes[index],
        slot: index < scene.logged ? scene.logged - 1 - index : -1,
      }))
      .reverse(),
    ...earlier.map((mail, index) => ({
      mail,
      route: undefined,
      slot: scene.logged + index,
    })),
  ];
  return (
    <div
      data-sheet="hub"
      className="rounded-panel bg-surface shadow-menu flex flex-col overflow-hidden"
    >
      <HeroRequest scene={scene} />
      <p className="px-4 pt-5 pb-2 font-semibold sm:px-6">E-mails</p>
      <ul className="px-1 sm:px-3">
        {rows.map(({ mail, route, slot }) => (
          <li
            key={mail.id}
            data-from={route}
            data-slot={slot < 0 || slot > 3 ? "out" : slot > 2 ? "wide" : "in"}
            className="send-row"
          >
            <div className="min-h-0 overflow-hidden">
              <div className="px-3 py-2.5">
                <EmailSummary item={mail} time={demoTime(mail.createdAt)} />
              </div>
            </div>
          </li>
        ))}
      </ul>
      <ol className="bg-raised/50 mt-3 min-h-34 px-4 py-4 sm:min-h-30 sm:px-6">
        <EventItem {...scene.latest} time={demoTime(scene.latest.at)} />
      </ol>
    </div>
  );
}
