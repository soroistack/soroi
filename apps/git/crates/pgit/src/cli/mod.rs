mod auth;
mod workspace;
mod mr;
pub mod output;
mod pipeline;
mod repo;

use std::path::PathBuf;

use anyhow::Result;
use clap::{Args, Parser, Subcommand};

use crate::config::Executor;
use crate::runner;

#[derive(Parser)]
#[command(
    name = "pgit",
    version,
    about = "Work with PlainGit from the command line, and run CI jobs.",
    long_about = "Work with PlainGit from the command line, and run CI jobs.\n\n\
        Start with pgit login. Repo commands find the repository from the origin remote \
        of the current folder, or from -R owner/name."
)]
pub struct Cli {
    #[command(subcommand)]
    pub command: Command,
}

#[derive(Subcommand)]
pub enum Command {
    /// Save the server URL and an access token
    Login {
        /// Server URL, for example https://git.example.com
        #[arg(long)]
        url: String,
        /// Access token (pgt_...) from Settings, Access tokens. Read from stdin when left out.
        #[arg(long)]
        token: Option<String>,
    },
    /// Remove the saved login
    Logout,
    /// List, create and clone repositories
    #[command(subcommand)]
    Repo(RepoCmd),
    /// Work with merge requests
    Mr {
        #[command(flatten)]
        repo: RepoArg,
        #[command(subcommand)]
        cmd: MrCmd,
    },
    /// List, run, cancel and retry pipelines
    Pipeline {
        #[command(flatten)]
        repo: RepoArg,
        #[command(subcommand)]
        cmd: PipelineCmd,
    },
    /// Read CI job logs
    Job {
        #[command(flatten)]
        repo: RepoArg,
        #[command(subcommand)]
        cmd: JobCmd,
    },
    /// List and create workspaces
    #[command(subcommand, visible_alias = "ws")]
    Workspace(WorkspaceCmd),
    /// Register and run a CI runner
    #[command(subcommand)]
    Runner(RunnerCmd),
}

#[derive(Args)]
pub struct RepoArg {
    /// Repository as owner/name. Default: from the origin remote of the current folder.
    #[arg(short = 'R', long = "repo", global = true, value_name = "OWNER/NAME")]
    pub repo: Option<String>,
}

#[derive(Args)]
pub struct JsonArg {
    /// Print the raw API JSON
    #[arg(long)]
    pub json: bool,
}

#[derive(Subcommand)]
pub enum RepoCmd {
    /// List the repositories you own or work on
    List {
        #[command(flatten)]
        json: JsonArg,
    },
    /// Create a repository (private unless --public)
    Create {
        name: String,
        /// Create it in this workspace instead of your personal one
        #[arg(long)]
        workspace: Option<String>,
        #[arg(long)]
        public: bool,
        #[arg(long, default_value = "")]
        description: String,
    },
    /// Clone a repository over SSH (or HTTPS with --https)
    Clone {
        /// Repository as owner/name
        repo: String,
        /// Target folder. Default: the repository name.
        dir: Option<PathBuf>,
        #[arg(long)]
        https: bool,
    },
}

#[derive(Subcommand)]
pub enum MrCmd {
    /// List merge requests
    List {
        #[arg(long, value_parser = ["open", "merged", "closed", "all"], default_value = "open")]
        state: String,
        #[command(flatten)]
        json: JsonArg,
    },
    /// Open a merge request
    Create {
        #[arg(long)]
        title: String,
        #[arg(long, default_value = "")]
        description: String,
        /// Branch with the changes. Default: the current git branch.
        #[arg(long)]
        source: Option<String>,
        /// Branch to merge into. Default: the repository's default branch.
        #[arg(long)]
        target: Option<String>,
    },
    /// Show a merge request with its comments
    View {
        number: u64,
        #[command(flatten)]
        json: JsonArg,
    },
    /// Merge a merge request and delete its source branch
    Merge {
        number: u64,
        /// Do not delete the source branch
        #[arg(long)]
        keep_branch: bool,
    },
    /// Add a comment to a merge request
    Comment { number: u64, body: String },
}

#[derive(Subcommand)]
pub enum PipelineCmd {
    /// List the last 50 pipelines, newest first
    List {
        /// Only pipelines for this branch or ref
        #[arg(long = "ref")]
        git_ref: Option<String>,
        #[command(flatten)]
        json: JsonArg,
    },
    /// Show a pipeline and its jobs
    View {
        id: u64,
        #[command(flatten)]
        json: JsonArg,
    },
    /// Run the pipeline file of a branch now
    Run {
        /// Branch to run. Default: the current git branch, else the default branch.
        #[arg(long = "ref")]
        git_ref: Option<String>,
    },
    /// Cancel the unfinished jobs of a pipeline
    Cancel { id: u64 },
    /// Start a new pipeline for the same commit
    Retry { id: u64 },
}

#[derive(Subcommand)]
pub enum JobCmd {
    /// Print the log of a job
    Log {
        id: u64,
        /// Keep printing new output until the job ends
        #[arg(short, long)]
        follow: bool,
    },
}

#[derive(Subcommand)]
pub enum WorkspaceCmd {
    /// List your personal workspace and the team workspaces you belong to
    List {
        #[command(flatten)]
        json: JsonArg,
    },
    /// Create a team workspace. You become its owner.
    Create {
        slug: String,
        /// Display name. Default: the slug.
        #[arg(long)]
        name: Option<String>,
    },
}

#[derive(Subcommand)]
pub enum RunnerCmd {
    /// Register this machine as a runner and save its token
    Register {
        /// Server URL, for example https://git.example.com
        #[arg(long)]
        url: String,
        /// Registration token (pgrt_...) from Settings, Runners
        #[arg(long)]
        token: String,
        /// Runner name. Default: the host name.
        #[arg(long)]
        name: Option<String>,
        /// Comma-separated labels, for example docker,linux
        #[arg(long, value_delimiter = ',')]
        labels: Vec<String>,
        /// How jobs run: docker runs each job in a container, shell runs it on this machine
        #[arg(long, value_enum, default_value = "docker")]
        executor: Executor,
        /// Config file. Default: /etc/pgit/runner.toml as root, else ~/.config/pgit/runner.toml.
        #[arg(long)]
        config: Option<PathBuf>,
    },
    /// Poll the server for jobs and run them until stopped
    Run {
        /// Config file. Default: /etc/pgit/runner.toml as root, else ~/.config/pgit/runner.toml.
        #[arg(long)]
        config: Option<PathBuf>,
        /// Number of jobs to run at the same time. Default: the value in the config, else 1.
        #[arg(long)]
        concurrency: Option<usize>,
    },
    /// Write a systemd unit that runs pgit runner run at boot
    InstallService {
        /// Runner config for the service. Default: /etc/pgit/runner.toml as root, else ~/.config/pgit/runner.toml.
        #[arg(long)]
        config: Option<PathBuf>,
        /// Where to write the unit
        #[arg(long, default_value = "/etc/systemd/system/pgit-runner.service")]
        output: PathBuf,
    },
}

pub fn run(cli: Cli) -> Result<()> {
    match cli.command {
        Command::Login { url, token } => auth::login(&url, token),
        Command::Logout => auth::logout(),
        Command::Repo(cmd) => repo::run(cmd),
        Command::Mr { repo, cmd } => mr::run(repo.repo.as_deref(), cmd),
        Command::Pipeline { repo, cmd } => pipeline::run(repo.repo.as_deref(), cmd),
        Command::Job { repo, cmd } => pipeline::run_job(repo.repo.as_deref(), cmd),
        Command::Workspace(cmd) => workspace::run(cmd),
        Command::Runner(cmd) => runner::run_command(cmd),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use clap::CommandFactory;

    #[test]
    fn cli_definition_is_valid() {
        Cli::command().debug_assert();
    }

    #[test]
    fn repo_flag_works_after_subcommand() {
        let cli = Cli::try_parse_from(["pgit", "mr", "list", "-R", "kaarel/shop", "--state", "all"]).unwrap();
        let Command::Mr { repo, cmd: MrCmd::List { state, .. } } = cli.command else { panic!() };
        assert_eq!(repo.repo.as_deref(), Some("kaarel/shop"));
        assert_eq!(state, "all");
    }

    #[test]
    fn labels_split_on_commas() {
        let cli = Cli::try_parse_from([
            "pgit",
            "runner",
            "register",
            "--url",
            "https://x",
            "--token",
            "pgrt_a",
            "--labels",
            "docker,linux",
        ])
        .unwrap();
        let Command::Runner(RunnerCmd::Register { labels, executor, .. }) = cli.command else { panic!() };
        assert_eq!(labels, ["docker", "linux"]);
        assert_eq!(executor, Executor::Docker);
    }
}
