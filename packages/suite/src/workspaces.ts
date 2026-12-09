// `itemCount` is how many of the app's main things (issues, pages, projects) the workspace holds.
// The switcher shows it, so people find data that sits in another workspace.
export type SuiteWorkspace = {
  id: string;
  name: string;
  role?: string | null;
  itemCount?: number | null;
};
