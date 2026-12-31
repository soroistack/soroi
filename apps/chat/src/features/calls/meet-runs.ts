import { appRuns, isLocal } from "@soroi/suite/urls";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

// A suite without Soroi Meet has no call button and no /meet command.
export const meetRuns = appRuns("meet", isLocal(SOROI_DOMAIN));
