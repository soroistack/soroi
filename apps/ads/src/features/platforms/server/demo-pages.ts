import type { PageNetwork } from "~/features/platforms/platform";

type DemoPost = {
  network: PageNetwork;
  text: string;
  daysAgo: number;
  reactions: number;
  // A boost that ran or still runs, counted from the post's day.
  boost?: { dailyBudget: number; days: number };
};

// A demo Meta account starts with a Facebook page, an Instagram profile and these posts.
export const demoPosts: DemoPost[] = [
  {
    network: "facebook",
    text: "First frost is on its way.\nBook your winter tyre change this week and skip the November queue.",
    daysAgo: 3,
    reactions: 48,
    boost: { dailyBudget: 800, days: 7 },
  },
  {
    network: "instagram",
    text: "Clean, dry and labelled: this is where your summer tyres sleep until April.",
    daysAgo: 6,
    reactions: 132,
  },
  {
    network: "facebook",
    text: "We now work on Saturdays too.\nThe van comes to you from 9 to 15.",
    daysAgo: 12,
    reactions: 27,
  },
  {
    network: "instagram",
    text: "Tyre change in a car park, done before the coffee gets cold.",
    daysAgo: 19,
    reactions: 210,
    boost: { dailyBudget: 600, days: 5 },
  },
  {
    network: "facebook",
    text: "How deep is the tread of your winter tyres?\nUnder 4 mm is too little for snow. We check it for free at every change.",
    daysAgo: 33,
    reactions: 64,
    boost: { dailyBudget: 1000, days: 10 },
  },
  {
    network: "facebook",
    text: "The tyre hotel has room for 40 more sets this season.",
    daysAgo: 47,
    reactions: 19,
  },
];
