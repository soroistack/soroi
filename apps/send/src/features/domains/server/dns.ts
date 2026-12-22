import { Resolver } from "node:dns/promises";
import { env } from "~/platform/env";

const resolver = new Resolver({ timeout: 3_000, tries: 2 });

// Null when the name server did not answer. That says nothing about the record.
async function readTxt(name: string): Promise<string[] | null> {
  try {
    return (await resolver.resolveTxt(name)).map((parts) => parts.join(""));
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : "";
    return code === "ENOTFOUND" || code === "ENODATA" ? [] : null;
  }
}

/** Whether the ownership and DMARC records exist. Null means the DNS did not answer. */
export async function readOwnRecords(name: string, proof: string) {
  // The same rule as the made-up SES: domains under .test always have their records.
  if (env.APP_ENV !== "production" && name.endsWith(".test"))
    return { proofFound: true, dmarcFound: true };
  const [proofs, dmarc] = await Promise.all([
    readTxt(`_soroi-send.${name}`),
    readTxt(`_dmarc.${name}`),
  ]);
  return {
    proofFound: proofs && proofs.some((value) => value.trim() === proof),
    dmarcFound: dmarc && dmarc.some((value) => /^v=DMARC1\b/i.test(value)),
  };
}
