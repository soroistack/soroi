import { createServerFn } from "@tanstack/react-start";

// The live price list for the public database hosting page. Prices come from the provider's price
// list, so they can be unavailable. The page then shows the sizes without prices.
export const getPlanPrices = createServerFn({ method: "GET" }).handler(
  async () => {
    try {
      const { getDatabasePlanPrices } =
        await import("~/features/databases/server/service");
      return await getDatabasePlanPrices();
    } catch (error) {
      console.error("Database plan prices are unavailable", error);
      return null;
    }
  },
);

export type PlanPrices = Awaited<ReturnType<typeof getPlanPrices>>;
