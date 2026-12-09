import type { AppDatabaseState } from "~/features/app-databases/components/use-app-database-reveal";
import { Eye, KeyRound, TriangleAlert } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useT } from "~/features/i18n/use-t";
import { Button } from "~/ui/Button";
import { CopyButton } from "~/ui/CopyButton";
import { fadeRise } from "~/ui/motion-presets";

// A new password waits here until its owner reveals it. Dokkr wipes its copy on reveal.
export function AppDatabaseCredentials({ state }: { state: AppDatabaseState }) {
  const t = useT();
  const { pending, revealed } = state;
  const role = state.data.database?.role ?? "";
  return (
    <AnimatePresence initial={false}>
      {pending || revealed ? (
        <motion.section
          key="credentials"
          variants={fadeRise}
          initial="hidden"
          animate="visible"
          exit="exit"
          aria-label={t("appDatabases.appDatabaseCredentials.oneTimePassword")}
          className="border-plasma/40 bg-plasma/8 rounded-panel flex flex-col gap-3 border px-4 py-4 sm:px-5"
        >
          {revealed ? (
            <>
              <h2 className="text-fg flex items-center gap-2 text-sm font-medium">
                <KeyRound className="text-plasma size-4" aria-hidden />
                {t("appDatabases.appDatabaseCredentials.passwordFor")}
                <span className="font-mono">{revealed.role}</span>
              </h2>
              <div className="bg-raised rounded-control flex items-start gap-2 px-3 py-2">
                <code className="text-fg min-w-0 flex-1 font-mono text-sm break-all">
                  {revealed.password}
                </code>
                <CopyButton
                  value={revealed.password}
                  label={t("databases.copy.password")}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-fg-muted">
                  {t("appDatabases.appDatabaseCredentials.throughTheSshTunnel")}
                </span>
                <code className="text-fg font-mono break-all">
                  {revealed.localUrl}
                </code>
                <CopyButton
                  value={revealed.localUrl}
                  label={t(
                    "appDatabases.appDatabaseCredentials.localConnectionString",
                  )}
                />
              </div>
              <p className="text-fg flex items-start gap-2 text-sm">
                <TriangleAlert
                  className="text-flare mt-0.5 size-4 shrink-0"
                  aria-hidden
                />
                {t("appDatabases.appDatabaseCredentials.copyItNowSoroi")}
              </p>
              <Button
                variant="primary"
                size="sm"
                className="self-end"
                onClick={state.dismiss}
              >
                {t("appDatabases.appDatabaseCredentials.iSavedIt")}
              </Button>
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <KeyRound className="text-plasma size-4" aria-hidden />
              <p className="text-fg min-w-0 flex-1 text-sm">
                {t("appDatabases.appDatabaseCredentials.thePasswordFor")}
                <span className="font-mono">{role}</span>{" "}
                {t("appDatabases.appDatabaseCredentials.isReadyForYour")}
              </p>
              <Button
                variant="secondary"
                size="sm"
                loading={state.revealing}
                onClick={state.reveal}
              >
                <Eye />
                {t("appDatabases.appDatabaseCredentials.revealOnce")}
              </Button>
            </div>
          )}
        </motion.section>
      ) : null}
    </AnimatePresence>
  );
}
