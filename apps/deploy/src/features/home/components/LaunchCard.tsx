import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { motion } from "motion/react";
import { useFormat } from "~/features/i18n/use-t";
import { useT } from "~/features/i18n/use-t";
import { GlassPanel } from "~/ui/GlassPanel";
import { listItem } from "~/ui/motion-presets";
import { NumberTicker } from "~/ui/NumberTicker";

interface LaunchCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  // Monthly price before anything is planned. Null shows `priceNote` instead.
  monthlyCents: number | null;
  priceNote?: string;
  children?: ReactNode;
  action: ReactNode;
}

// One quick-launch card: what it makes, the defaults to tweak, the price, one button.
export function LaunchCard({
  icon: Icon,
  title,
  description,
  monthlyCents,
  priceNote,
  children,
  action,
}: LaunchCardProps) {
  const t = useT();
  const format = useFormat();
  return (
    <motion.div variants={listItem} className="flex">
      <GlassPanel className="hover:border-line-strong flex w-full flex-col gap-4 p-5 transition-colors">
        <div className="flex items-start gap-3">
          <span className="bg-raised text-ion rounded-control grid size-10 shrink-0 place-items-center">
            <Icon className="size-5" />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h3 className="font-display text-fg text-base font-medium tracking-tight">
              {title}
            </h3>
            <p className="text-fg-muted text-[0.8125rem] leading-snug">
              {description}
            </p>
          </div>
        </div>
        <div className="flex flex-1 flex-col gap-3">{children}</div>
        <div className="border-line flex items-center justify-between gap-3 border-t pt-4">
          {monthlyCents === null ? (
            <span className="text-fg-subtle text-[0.8125rem]">
              {priceNote ?? t("home.launchCard.priceUnavailable")}
            </span>
          ) : monthlyCents === 0 ? (
            <span className="text-fg font-mono text-base">
              {t("home.launchCard.free")}
            </span>
          ) : (
            <span className="text-fg text-sm">
              <NumberTicker
                value={monthlyCents}
                format={(cents) => format.money(Math.round(cents))}
                className="text-base"
              />
              <span className="text-fg-subtle text-xs">
                {" "}
                {t("home.launchCard.mo")}
              </span>
            </span>
          )}
          {action}
        </div>
      </GlassPanel>
    </motion.div>
  );
}
