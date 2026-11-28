use std::path::PathBuf;
use std::process::Stdio;
use std::sync::Arc;
use std::time::Duration;

use anyhow::Context;
use gitd::flags::{self, Flag, Kind, Outcome};
use gitd::{http, internal_api, ssh, web};
use tokio::net::TcpListener;
use tokio::signal::unix::{SignalKind, signal};

const USAGE: &str = "Usage:
  plaingit serve [flags]
  plaingit user create --username NAME --email EMAIL --password PASS [--data DIR]
  plaingit token create --username NAME [--name NAME] [--data DIR]
Add -h to a command for its flags.";

const fn flag(
    name: &'static str,
    env: Option<&'static str>,
    default: &'static str,
    help: &'static str,
    kind: Kind,
) -> Flag {
    Flag { name, env, default, help, kind }
}

const DATA_FLAG: Flag = flag("data", Some("PLAINGIT_DATA"), "./data", "data folder", Kind::Text);
const DATABASE_FLAG: Flag = flag(
    "database-url",
    Some("PLAINGIT_DATABASE_URL"),
    "",
    "Postgres URL (postgres://...); empty uses SQLite in the data folder",
    Kind::Text,
);

const SERVE_FLAGS: &[Flag] = &[
    flag("data", Some("PLAINGIT_DATA"), "./data", "data folder: database, repos and SSH host key", Kind::Text),
    flag("http", Some("PLAINGIT_HTTP"), ":3000", "HTTP listen address", Kind::Text),
    flag("ssh", Some("PLAINGIT_SSH"), ":2222", "SSH listen address, empty to turn SSH off", Kind::Text),
    flag("url", Some("PLAINGIT_URL"), "http://localhost:3000", "public URL of the web UI", Kind::Text),
    flag("ssh-port", None, "0", "SSH port shown in clone URLs (default: the listen port)", Kind::Int),
    flag(
        "open-signup",
        Some("PLAINGIT_OPEN_SIGNUP"),
        "false",
        "let anyone sign up (the first user can always sign up)",
        Kind::Bool,
    ),
    flag("name", Some("PLAINGIT_NAME"), "Soroi Git", "instance name in the page title", Kind::Text),
    flag(
        "dev-web",
        Some("PLAINGIT_DEV_WEB"),
        "",
        "run the web app from this source folder with Vite and hot reload, instead of the embedded build",
        Kind::Text,
    ),
    flag("mirror-interval", None, "10m", "how often mirrors fetch from their source", Kind::Duration),
    flag("oidc-issuer", Some("PLAINGIT_OIDC_ISSUER"), "", "OIDC issuer URL; empty turns OIDC login off", Kind::Text),
    flag("oidc-client-id", Some("PLAINGIT_OIDC_CLIENT_ID"), "", "OIDC client ID", Kind::Text),
    flag("oidc-client-secret", Some("PLAINGIT_OIDC_CLIENT_SECRET"), "", "OIDC client secret", Kind::Text),
    flag("oidc-name", Some("PLAINGIT_OIDC_NAME"), "SSO", "provider name on the login button", Kind::Text),
    flag(
        "google-client-id",
        Some("PLAINGIT_GOOGLE_CLIENT_ID"),
        "",
        "Google OAuth client ID; turns on Continue with Google",
        Kind::Text,
    ),
    flag("google-client-secret", Some("PLAINGIT_GOOGLE_CLIENT_SECRET"), "", "Google OAuth client secret", Kind::Text),
    flag(
        "proton-client-id",
        Some("PLAINGIT_PROTON_CLIENT_ID"),
        "",
        "SimpleLogin app ID; turns on Continue with Proton",
        Kind::Text,
    ),
    flag("proton-client-secret", Some("PLAINGIT_PROTON_CLIENT_SECRET"), "", "SimpleLogin app secret", Kind::Text),
    flag(
        "pgit-binary",
        Some("PLAINGIT_PGIT_BINARY"),
        "",
        "pgit CLI binary to offer for download; default: a pgit file next to this binary",
        Kind::Text,
    ),
    flag(
        "source-url",
        Some("PLAINGIT_SOURCE_URL"),
        "",
        "git URL of the source code, shown on the landing page for self-hosting",
        Kind::Text,
    ),
    flag(
        "github-api-url",
        Some("PLAINGIT_GITHUB_API_URL"),
        "",
        "GitHub API address for the GitHub integration (default: https://api.github.com)",
        Kind::Text,
    ),
    DATABASE_FLAG,
];

const USER_FLAGS: &[Flag] = &[
    DATA_FLAG,
    flag("username", None, "", "username", Kind::Text),
    flag("email", None, "", "email", Kind::Text),
    flag("password", None, "", "password, at least 8 characters", Kind::Text),
    DATABASE_FLAG,
];

const TOKEN_FLAGS: &[Flag] = &[
    DATA_FLAG,
    flag("username", None, "", "username", Kind::Text),
    flag("name", None, "cli", "token name", Kind::Text),
    DATABASE_FLAG,
];

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if matches!(args.first().map(String::as_str), Some("-h" | "--help" | "help")) {
        println!("{USAGE}");
        return;
    }
    let runtime = tokio::runtime::Builder::new_multi_thread().enable_all().build().expect("start the tokio runtime");
    let result = runtime.block_on(async {
        match args.iter().map(String::as_str).collect::<Vec<_>>().as_slice() {
            ["user", "create", ..] => cli("user create", USER_FLAGS, &args[2..]).await,
            ["token", "create", ..] => cli("token create", TOKEN_FLAGS, &args[2..]).await,
            ["serve", ..] => serve(&args[1..]).await,
            ["hook", "pre-receive"] => gitd::push_through::run_hook().await,
            _ => serve(&args).await,
        }
    });
    match result {
        Ok(code) => std::process::exit(code),
        Err(err) => {
            eprintln!("plaingit: {err:#}");
            std::process::exit(1);
        }
    }
}

fn parse_or_exit(command: &str, list: &[Flag], args: &[String]) -> flags::Parsed {
    match flags::parse(command, list, args) {
        Outcome::Parsed(p) => p,
        Outcome::Help(text) => {
            eprint!("{text}");
            std::process::exit(0);
        }
        Outcome::Error(text) => {
            eprint!("{text}");
            std::process::exit(2);
        }
    }
}

fn data_dir(raw: &str) -> anyhow::Result<PathBuf> {
    let dir = std::path::absolute(raw)?;
    std::fs::create_dir_all(dir.join("repos")).with_context(|| format!("create {}", dir.display()))?;
    Ok(dir)
}

/// `user create` and `token create` run the web binary once in CLI mode, because the web app owns the database.
async fn cli(command: &str, list: &[Flag], args: &[String]) -> anyhow::Result<i32> {
    let parsed = parse_or_exit(command, list, args);
    let data = data_dir(&parsed.text("data"))?;
    let mut input = serde_json::Map::new();
    input.insert("command".into(), command.into());
    for f in list.iter().filter(|f| f.name != "data" && f.name != "database-url") {
        input.insert(f.name.into(), parsed.text(f.name).into());
    }
    let env = vec![
        ("PLAINGIT_CLI".to_string(), serde_json::Value::Object(input).to_string()),
        ("PLAINGIT_DATA".to_string(), data.display().to_string()),
        ("PLAINGIT_DATABASE_URL".to_string(), parsed.text("database-url")),
        ("PORT".to_string(), "0".to_string()),
        ("HOST".to_string(), "127.0.0.1".to_string()),
        // srvx prints "Listening on" to stdout unless TEST is set. Scripts read the token from stdout.
        ("TEST".to_string(), "1".to_string()),
    ];
    let source = match std::env::var("PLAINGIT_DEV_WEB") {
        Ok(dir) if !dir.is_empty() => {
            anyhow::bail!("{command} needs the embedded web app; build it with `pnpm build` ({dir})")
        }
        _ => web::Source::Embedded,
    };
    let mut child = web::spawn(&source, &data, &env, Stdio::inherit())?;
    let status = child.wait().await?;
    Ok(status.code().unwrap_or(1))
}

fn listen_addr(addr: &str) -> String {
    if addr.starts_with(':') { format!("0.0.0.0{addr}") } else { addr.to_string() }
}

fn exe_sibling(name: &str) -> Option<PathBuf> {
    let path = std::env::current_exe().ok()?.parent()?.join(name);
    path.is_file().then_some(path)
}

async fn git_installed() -> bool {
    tokio::process::Command::new("git")
        .arg("--version")
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .await
        .is_ok_and(|s| s.success())
}

async fn serve(args: &[String]) -> anyhow::Result<i32> {
    let f = parse_or_exit("serve", SERVE_FLAGS, args);
    if !git_installed().await {
        anyhow::bail!("git is not installed. Install git 2.40 or newer");
    }
    let data = data_dir(&f.text("data"))?;
    let base_url = f.text("url");
    let uri: hyper::Uri = base_url.parse().map_err(|_| anyhow::anyhow!("invalid --url {base_url:?}"))?;
    let (Some(scheme), Some(authority)) = (uri.scheme_str(), uri.authority()) else {
        anyhow::bail!("invalid --url {base_url:?}");
    };
    let forwarded_proto = if scheme == "https" { "https" } else { "http" };
    let ssh_addr = f.text("ssh");
    let mut ssh_port = f.int("ssh-port");
    if ssh_port == 0 && !ssh_addr.is_empty() {
        ssh_port = ssh_addr.rsplit_once(':').and_then(|(_, p)| p.parse().ok()).unwrap_or(0);
    }
    if !f.text("oidc-issuer").is_empty() && f.text("oidc-client-id").is_empty() {
        anyhow::bail!("--oidc-client-id is required with --oidc-issuer");
    }
    let pgit = match f.text("pgit-binary") {
        p if p.is_empty() => exe_sibling("pgit"),
        p => Some(PathBuf::from(p)).filter(|p| p.is_file()),
    };
    let dev_web = f.text("dev-web");
    let source =
        if dev_web.is_empty() { web::Source::Embedded } else { web::Source::Dev(std::path::absolute(&dev_web)?) };

    let secret = secret_hex();
    let web_port = web::free_port()?;
    let mut env: Vec<(String, String)> = vec![
        ("PORT".into(), web_port.to_string()),
        ("HOST".into(), "127.0.0.1".into()),
        ("PLAINGIT_INTERNAL_SECRET".into(), secret.clone()),
        ("PLAINGIT_DATA".into(), data.display().to_string()),
        ("PLAINGIT_URL".into(), base_url.clone()),
        ("PLAINGIT_SSH_HOST".into(), authority.host().to_string()),
        ("PLAINGIT_SSH_PORT".into(), ssh_port.to_string()),
        ("PLAINGIT_OPEN_SIGNUP".into(), if f.bool("open-signup") { "1" } else { "" }.into()),
        ("PLAINGIT_MIRROR_INTERVAL".into(), f.duration("mirror-interval").as_secs().to_string()),
        ("PLAINGIT_PGIT_BINARY".into(), pgit.as_ref().map(|p| p.display().to_string()).unwrap_or_default()),
        ("PLAINGIT_BINARY_SIZE".into(), binary_size().to_string()),
    ];
    for name in [
        "name",
        "oidc-issuer",
        "oidc-client-id",
        "oidc-client-secret",
        "oidc-name",
        "google-client-id",
        "google-client-secret",
        "proton-client-id",
        "proton-client-secret",
        "source-url",
        "github-api-url",
        "database-url",
    ] {
        env.push((format!("PLAINGIT_{}", name.to_uppercase().replace('-', "_")), f.text(name)));
    }

    let http_listener = TcpListener::bind(listen_addr(&f.text("http")))
        .await
        .with_context(|| format!("listen on {}", f.text("http")))?;
    let ssh_listener = if ssh_addr.is_empty() {
        None
    } else {
        Some(TcpListener::bind(listen_addr(&ssh_addr)).await.with_context(|| format!("listen on {ssh_addr}"))?)
    };
    let host_key = ssh::load_host_key(&data)?;

    let push_through = gitd::push_through::install(&data)?;
    let mut child = web::spawn(&source, &data, &env, Stdio::inherit())?;
    let api = internal_api::InternalApi {
        client: internal_api::http_client(),
        base: format!("http://127.0.0.1:{web_port}").into(),
        secret: secret.into(),
        push_through: Some(Arc::new(push_through)),
    };
    let state = Arc::new(http::HttpState {
        api: api.clone(),
        downloads: http::Downloads { plaingit: std::env::current_exe().ok(), pgit },
        forwarded_proto,
    });
    eprintln!("gitd: http listening on {} for {base_url}", f.text("http"));
    let http_task = tokio::spawn(http::serve(http_listener, state));
    let ssh_task = ssh_listener.map(|listener| {
        eprintln!("gitd: ssh listening on {ssh_addr}");
        tokio::spawn(ssh::serve(listener, host_key, api.clone()))
    });

    let mut term = signal(SignalKind::terminate())?;
    let mut int = signal(SignalKind::interrupt())?;
    let code = tokio::select! {
        status = child.wait() => {
            eprintln!("gitd: the web app stopped: {}", status.map(|s| s.to_string()).unwrap_or_else(|e| e.to_string()));
            1
        }
        _ = term.recv() => 0,
        _ = int.recv() => 0,
        res = async { match ssh_task { Some(t) => t.await, None => std::future::pending().await } } => {
            eprintln!("gitd: ssh server stopped: {res:?}");
            1
        }
    };
    http_task.abort();
    web::stop(&mut child, Duration::from_secs(5)).await;
    Ok(code)
}

/// A new secret on every start. Only gitd and the web process know it, so /internal/ answers no one else.
fn secret_hex() -> String {
    let bytes: [u8; 32] = rand::random();
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn binary_size() -> u64 {
    std::env::current_exe().and_then(std::fs::metadata).map(|m| m.len()).unwrap_or(0)
}
