import type { Page } from "./types";
import { ErrorPage } from "../errors/ErrorPage";
import { LoginPage } from "../accounts/LoginPage";
import { SignupPage } from "../accounts/SignupPage";
import { SettingsPage } from "../accounts/SettingsPage";
import { HomePage } from "../repos/HomePage";
import { LandingPage } from "../landing/LandingPage";
import { NamespacePage } from "../repos/NamespacePage";
import { NewRepoPage } from "../repos/NewRepoPage";
import { RepoSettingsPage } from "../repos/RepoSettingsPage";
import { RepoLayout } from "../browse/RepoLayout";
import { EmptyRepoPage } from "../browse/EmptyRepoPage";
import { TreePage } from "../browse/TreePage";
import { BlobPage } from "../browse/BlobPage";
import { BlamePage } from "../browse/BlamePage";
import { CommitsPage } from "../browse/CommitsPage";
import { CommitPage } from "../browse/CommitPage";
import { RefsPage } from "../browse/RefsPage";
import { MRListPage } from "../mergerequests/MRListPage";
import { MRPage } from "../mergerequests/MRPage";
import { NewMRPage } from "../mergerequests/NewMRPage";
import { NewWorkspacePage } from "../repos/NewWorkspacePage";
import { ComparePage } from "../compare/ComparePage";
import { GraphPage } from "../graph/GraphPage";
import { JobPage } from "../pipelines/JobPage";
import { PipelinePage } from "../pipelines/PipelinePage";
import { PipelinesPage } from "../pipelines/PipelinesPage";

export function PageView({ page }: { page: Page }) {
  switch (page.kind) {
    case "home":
      return <HomePage page={page} />;
    case "newWorkspace":
      return <NewWorkspacePage />;
    case "landing":
      return <LandingPage page={page} />;
    case "login":
      return <LoginPage page={page} />;
    case "signup":
      return <SignupPage page={page} />;
    case "settings":
      return <SettingsPage page={page} />;
    case "newRepo":
      return <NewRepoPage page={page} />;
    case "namespace":
      return <NamespacePage page={page} />;
    case "error":
    case "redirect":
      return <ErrorPage status={page.status} message={page.kind === "error" ? page.data.message : "Redirecting"} />;
  }
  return (
    <RepoLayout repo={page.repo} kind={page.kind}>
      {page.kind === "emptyRepo" && <EmptyRepoPage repo={page.repo} />}
      {page.kind === "tree" && <TreePage page={page} />}
      {page.kind === "blob" && <BlobPage page={page} />}
      {page.kind === "blame" && <BlamePage page={page} />}
      {page.kind === "commits" && <CommitsPage page={page} />}
      {page.kind === "commit" && <CommitPage page={page} />}
      {page.kind === "branches" && <RefsPage repo={page.repo} refs={page.data.branches} kind="branches" />}
      {page.kind === "tags" && <RefsPage repo={page.repo} refs={page.data.tags} kind="tags" />}
      {page.kind === "repoSettings" && <RepoSettingsPage page={page} />}
      {page.kind === "mergeRequests" && <MRListPage page={page} />}
      {page.kind === "newMergeRequest" && <NewMRPage page={page} />}
      {page.kind === "mergeRequest" && <MRPage page={page} />}
      {page.kind === "compare" && <ComparePage page={page} />}
      {page.kind === "graph" && <GraphPage page={page} />}
      {page.kind === "pipelines" && <PipelinesPage page={page} />}
      {page.kind === "pipeline" && <PipelinePage page={page} />}
      {page.kind === "job" && <JobPage page={page} />}
    </RepoLayout>
  );
}
