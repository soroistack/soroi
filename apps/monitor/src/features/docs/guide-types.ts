export type GuideStep = {
  title: string;
  text?: string;
  code?: { file?: string; language: string; code: string };
};

export type Guide = {
  id: string;
  name: string;
  group: string;
  // The package the guide installs. The docs page shows how to install it from this server.
  sdk: "js" | "php" | "python" | "none";
  summary: string;
  steps: GuideStep[];
};
