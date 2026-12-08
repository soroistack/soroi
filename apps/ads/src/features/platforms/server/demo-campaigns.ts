import type { Platform } from "~/features/platforms/platform";

type DemoCampaign = {
  name: string;
  kind: string;
  status: "active" | "paused";
  dailyBudget: number;
  cpc: number;
  ctrBp: number;
  resultBp: number;
  ads: { headline: string; body: string; cta: string; path: string }[];
};

// Demo accounts start with these. Some campaigns do clearly better than others, so moving budget makes sense.
export const demoCampaigns: Record<Platform, DemoCampaign[]> = {
  google: [
    {
      name: "Search: winter tyres",
      kind: "Search",
      status: "active",
      dailyBudget: 3000,
      cpc: 85,
      ctrBp: 650,
      resultBp: 900,
      ads: [
        {
          headline: "Winter tyres fitted at your door",
          body: "Book a time online. We come to your home or office with the van.",
          cta: "Book now",
          path: "/winter-tyres",
        },
        {
          headline: "Tyre change in 30 minutes",
          body: "No queue at the workshop. Prices with VAT on the page.",
          cta: "See prices",
          path: "/prices",
        },
      ],
    },
    {
      name: "Search: brand",
      kind: "Search",
      status: "active",
      dailyBudget: 800,
      cpc: 30,
      ctrBp: 1800,
      resultBp: 1400,
      ads: [
        {
          headline: "Acme Tyres, official site",
          body: "Mobile tyre change and tyre hotel in Tallinn.",
          cta: "Book now",
          path: "/",
        },
      ],
    },
    {
      name: "Performance Max: all services",
      kind: "Performance Max",
      status: "active",
      dailyBudget: 2500,
      cpc: 55,
      ctrBp: 180,
      resultBp: 300,
      ads: [
        {
          headline: "Tyres, wheels and a tyre hotel",
          body: "Everything for your car's wheels, at your door.",
          cta: "Learn more",
          path: "/services",
        },
      ],
    },
    {
      name: "Display: remarketing",
      kind: "Display",
      status: "paused",
      dailyBudget: 1000,
      cpc: 25,
      ctrBp: 60,
      resultBp: 150,
      ads: [
        {
          headline: "Still on summer tyres?",
          body: "The first frost comes early. Book a time this week.",
          cta: "Book now",
          path: "/winter-tyres",
        },
      ],
    },
  ],
  meta: [
    {
      name: "Winter tyres: Tallinn",
      kind: "Sales",
      status: "active",
      dailyBudget: 2000,
      cpc: 45,
      ctrBp: 140,
      resultBp: 250,
      ads: [
        {
          headline: "We change your tyres while you work",
          body: "The van comes to your office car park. Book a time in one minute.",
          cta: "Book now",
          path: "/winter-tyres",
        },
      ],
    },
    {
      name: "Reels: tyre hotel",
      kind: "Awareness",
      status: "active",
      dailyBudget: 1200,
      cpc: 20,
      ctrBp: 90,
      resultBp: 80,
      ads: [
        {
          headline: "No tyres in your hallway",
          body: "We keep your summer tyres clean and dry until spring.",
          cta: "Learn more",
          path: "/tyre-hotel",
        },
      ],
    },
    {
      name: "Lookalike: past customers",
      kind: "Sales",
      status: "paused",
      dailyBudget: 1500,
      cpc: 60,
      ctrBp: 110,
      resultBp: 350,
      ads: [
        {
          headline: "Your neighbours already book with us",
          body: "Tyre change at your door, from 45 €.",
          cta: "Book now",
          path: "/",
        },
      ],
    },
  ],
};
