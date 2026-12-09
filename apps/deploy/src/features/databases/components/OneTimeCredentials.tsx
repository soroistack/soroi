import type { CredentialReveal } from "~/features/databases/components/use-credential-reveal";
import type { DatabaseDetailData } from "~/features/databases/database-types";
import { Eye, KeyRound, TriangleAlert } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { RotatePasswordButton } from "~/features/databases/components/RotatePasswordButton";
import { Rich } from "~/features/i18n/components/Rich";
import { useT } from "~/features/i18n/use-t";
import { Button } from "~/ui/Button";
import { CopyButton } from "~/ui/CopyButton";
import { fadeRise } from "~/ui/motion-presets";

interface OneTimeCredentialsProps {
  database: DatabaseDetailData;
  credentials: CredentialReveal;
}

// A new password waits here until its owner reveals it. Dokkr wipes its copy on reveal.
export function OneTimeCredentials({
  database,
  credentials,
}: OneTimeCredentialsProps) {
  const t = useT();
  const { pending, revealed } = credentials;
  const show = Boolean(pending ?? revealed);

  return (
    <AnimatePresence initial={false}>
      {show ? (
        <motion.section
          key="credentials"
          variants={fadeRise}
          initial="hidden"
          animate="visible"
          exit="exit"
          aria-label={t("databases.oneTimeCredentials.oneTimePassword")}
          className="border-plasma/40 bg-plasma/8 rounded-panel flex flex-col gap-3 border px-4 py-4 sm:px-5"
        >
          {revealed ? (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <KeyRound className="text-plasma size-4" aria-hidden />
                <h2 className="text-fg text-sm font-medium">
                  <Rich
                    id="databases.oneTimeCredentials.connectionString"
                    nodes={{
                      role: <span className="font-mono">{revealed.role}</span>,
                    }}
                  />
                </h2>
              </div>
              <div className="bg-raised rounded-control flex items-start gap-2 px-3 py-2">
                <code className="text-fg min-w-0 flex-1 font-mono text-sm break-all">
                  {revealed.uri}
                </code>
                <CopyButton
                  value={revealed.uri}
                  label={t("databases.copy.connectionString")}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-fg-muted">
                  {t("databases.oneTimeCredentials.passwordOnly")}
                </span>
                <code className="text-fg font-mono break-all">
                  {revealed.password}
                </code>
                <CopyButton
                  value={revealed.password}
                  label={t("databases.copy.password")}
                />
              </div>
              <p className="text-fg flex items-start gap-2 text-sm">
                <TriangleAlert
                  className="text-flare mt-0.5 size-4 shrink-0"
                  aria-hidden
                />
                <span>
                  {t("databases.oneTimeCredentials.copyItNowSoroi")}
                  <RotatePasswordButton database={database} asLink />
                </span>
              </p>
              <Button
                variant="primary"
                size="sm"
                className="self-end"
                onClick={credentials.dismiss}
              >
                {t("databases.oneTimeCredentials.iSavedIt")}
              </Button>
            </>
          ) : pending ? (
            <div className="flex flex-wrap items-center gap-3">
              <KeyRound className="text-plasma size-4" aria-hidden />
              <p className="text-fg min-w-0 flex-1 text-sm">
                <Rich
                  id="databases.oneTimeCredentials.ready"
                  nodes={{
                    role: <span className="font-mono">{pending.role}</span>,
                  }}
                />
              </p>
              <Button
                variant="secondary"
                size="sm"
                loading={credentials.revealing}
                onClick={credentials.reveal}
              >
                <Eye />
                {t("databases.oneTimeCredentials.revealOnce")}
              </Button>
            </div>
          ) : null}
        </motion.section>
      ) : null}
    </AnimatePresence>
  );
}
