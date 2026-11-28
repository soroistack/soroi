//! Git over SSH. Keys are checked through the web app. Every session runs one git command, never a shell.

use std::collections::HashMap;
use std::path::Path;
use std::process::Stdio;
use std::sync::Arc;
use std::time::Duration;

use russh::keys::ssh_key::LineEnding;
use russh::keys::ssh_key::private::Ed25519Keypair;
use russh::keys::{HashAlg, PrivateKey};
use russh::server::{Auth, ChannelOpenHandle, Msg, Server, Session, VerifiedPublicKey};
use russh::{Channel, ChannelId, MethodKind, MethodSet};
use tokio::net::TcpListener;

use crate::internal_api::{AuthorizeRequest, InternalApi, User};
use crate::{gitcmd, push, push_through, refs, smart_http};

const MIRROR_OR_DENIED_FALLBACK: &str = "You do not have access to this repository";

/// Keeps one host key in the data folder. A new key would make every client warn about a changed host.
/// The file format is the same as the Go server's, so an existing key stays.
pub fn load_host_key(data_dir: &Path) -> anyhow::Result<PrivateKey> {
    let path = data_dir.join("ssh_host_ed25519_key");
    match std::fs::read_to_string(&path) {
        Ok(pem) => Ok(PrivateKey::from_openssh(pem)?),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => {
            let seed: [u8; 32] = rand::random();
            let mut key = PrivateKey::from(Ed25519Keypair::from_seed(&seed));
            key.set_comment("plaingit host key");
            let pem = key.to_openssh(LineEnding::LF)?;
            write_private(&path, pem.as_bytes())?;
            Ok(key)
        }
        Err(err) => Err(err.into()),
    }
}

fn write_private(path: &Path, data: &[u8]) -> std::io::Result<()> {
    use std::io::Write;
    use std::os::unix::fs::OpenOptionsExt;
    let mut f = std::fs::OpenOptions::new().write(true).create_new(true).mode(0o600).open(path)?;
    f.write_all(data)
}

pub async fn serve(listener: TcpListener, host_key: PrivateKey, api: InternalApi) -> std::io::Result<()> {
    let config = russh::server::Config {
        methods: MethodSet::from(&[MethodKind::PublicKey][..]),
        keys: vec![host_key],
        auth_rejection_time: Duration::from_millis(300),
        auth_rejection_time_initial: Some(Duration::ZERO),
        inactivity_timeout: Some(Duration::from_secs(3600)),
        nodelay: true,
        ..Default::default()
    };
    let mut server = SshServer { api };
    server.run_on_socket(Arc::new(config), &listener).await
}

struct SshServer {
    api: InternalApi,
}

impl Server for SshServer {
    type Handler = Connection;

    fn new_client(&mut self, _peer: Option<std::net::SocketAddr>) -> Connection {
        Connection {
            api: self.api.clone(),
            user: None,
            fingerprint: None,
            channels: HashMap::new(),
            protocol: HashMap::new(),
        }
    }
}

struct Connection {
    api: InternalApi,
    user: Option<User>,
    fingerprint: Option<String>,
    channels: HashMap<ChannelId, Channel<Msg>>,
    protocol: HashMap<ChannelId, String>,
}

impl russh::server::Handler for Connection {
    type Error = russh::Error;

    async fn auth_publickey(&mut self, _user: &str, key: VerifiedPublicKey<'_>) -> Result<Auth, Self::Error> {
        let fingerprint = key.public_key.fingerprint(HashAlg::Sha256).to_string();
        let req =
            AuthorizeRequest { protocol: "ssh", key_fingerprint: Some(fingerprint.clone()), ..Default::default() };
        match self.api.authorize(&req).await {
            Ok(d) if d.allow && d.user.is_some() => {
                self.user = d.user;
                self.fingerprint = Some(fingerprint);
                Ok(Auth::Accept)
            }
            Ok(_) => Ok(Auth::reject()),
            Err(err) => {
                eprintln!("gitd: ssh authorize: {err:#}");
                Ok(Auth::reject())
            }
        }
    }

    async fn channel_open_session(
        &mut self,
        channel: Channel<Msg>,
        reply: ChannelOpenHandle,
        _session: &mut Session,
    ) -> Result<(), Self::Error> {
        self.channels.insert(channel.id(), channel);
        reply.accept().await;
        Ok(())
    }

    async fn env_request(
        &mut self,
        channel: ChannelId,
        name: &str,
        value: &str,
        session: &mut Session,
    ) -> Result<(), Self::Error> {
        if name == "GIT_PROTOCOL" {
            self.protocol.insert(channel, value.to_string());
        }
        session.channel_success(channel)
    }

    async fn shell_request(&mut self, channel: ChannelId, session: &mut Session) -> Result<(), Self::Error> {
        session.channel_success(channel)?;
        if let Some(ch) = self.channels.remove(&channel) {
            let name = self.user.as_ref().map(|u| u.username.clone()).unwrap_or_default();
            tokio::spawn(finish(ch, 1, format!("Hi {name}! You are logged in, but PlainGit has no shell access.\n")));
        }
        Ok(())
    }

    async fn exec_request(
        &mut self,
        channel: ChannelId,
        data: &[u8],
        session: &mut Session,
    ) -> Result<(), Self::Error> {
        session.channel_success(channel)?;
        let Some(ch) = self.channels.remove(&channel) else { return Ok(()) };
        let command = String::from_utf8_lossy(data).into_owned();
        let job = Exec {
            api: self.api.clone(),
            user: self.user.clone(),
            fingerprint: self.fingerprint.clone().unwrap_or_default(),
            protocol: self.protocol.remove(&channel),
        };
        tokio::spawn(job.run(ch, command));
        Ok(())
    }
}

/// Sends a message to stderr and ends the session with the exit code.
async fn finish(ch: Channel<Msg>, code: u32, message: String) {
    if !message.is_empty() {
        let _ = ch.extended_data(1, message.as_bytes()).await;
    }
    let _ = ch.exit_status(code).await;
    let _ = ch.eof().await;
    let _ = ch.close().await;
}

/// Splits "git-upload-pack '/alice/app.git'" into the service and the repo's "namespace/name".
pub fn parse_command(command: &str) -> Result<(String, String), String> {
    let args = shlex::split(command).unwrap_or_default();
    let [service, path] = args.as_slice() else { return Err(String::new()) };
    if !smart_http::service_allowed(service) {
        return Err(format!("Unsupported command: {service}\n"));
    }
    let parts: Vec<&str> = path.trim_matches('/').split('/').collect();
    if parts.len() != 2 || parts.iter().any(|p| p.is_empty()) {
        return Err("Repository path must look like owner/repo.git\n".into());
    }
    let repo = parts[1].strip_suffix(".git").unwrap_or(parts[1]);
    Ok((service.clone(), format!("{}/{repo}", parts[0])))
}

struct Exec {
    api: InternalApi,
    user: Option<User>,
    fingerprint: String,
    protocol: Option<String>,
}

impl Exec {
    async fn run(self, ch: Channel<Msg>, command: String) {
        let (service, repo_path) = match parse_command(&command) {
            Ok(parsed) => parsed,
            Err(message) if message.is_empty() => {
                let name = self.user.as_ref().map(|u| u.username.clone()).unwrap_or_default();
                return finish(ch, 1, format!("Hi {name}! You are logged in, but PlainGit has no shell access.\n"))
                    .await;
            }
            Err(message) => return finish(ch, 1, message).await,
        };
        let req = AuthorizeRequest {
            protocol: "ssh",
            key_fingerprint: Some(self.fingerprint.clone()),
            repo: Some(repo_path),
            service: Some(service.clone()),
            fresh: true,
            ..Default::default()
        };
        let decision = match self.api.authorize(&req).await {
            Ok(d) => d,
            Err(err) => {
                eprintln!("gitd: ssh authorize: {err:#}");
                return finish(ch, 1, "The server is starting. Try again.\n".into()).await;
            }
        };
        let repo = match decision.repo {
            Some(repo) if decision.allow => repo,
            _ => {
                let message = if decision.message.is_empty() { MIRROR_OR_DENIED_FALLBACK } else { &decision.message };
                return finish(ch, 1, format!("{message}\n")).await;
            }
        };

        let receiving = service == "git-receive-pack";
        let before = if receiving { Some(refs::snapshot(&repo.dir).await) } else { None };
        let args: Vec<String> = if receiving {
            push_through::receive_pack_args(&self.api, &repo, &["."])
        } else {
            vec!["upload-pack".into(), ".".into()]
        };
        let mut cmd = gitcmd::command(&repo.dir, &args.iter().map(String::as_str).collect::<Vec<_>>());
        if let Some(p) = &self.protocol {
            cmd.env("GIT_PROTOCOL", p);
        }
        let push_id =
            if receiving { push_through::configure(&mut cmd, &self.api, &repo, self.user.as_ref()) } else { None };
        cmd.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
        let mut child = match cmd.spawn() {
            Ok(child) => child,
            Err(err) => {
                eprintln!("gitd: start git {service}: {err}");
                return finish(ch, 1, "Git error\n".into()).await;
            }
        };
        let (Some(mut stdin), Some(mut stdout), Some(mut stderr)) =
            (child.stdin.take(), child.stdout.take(), child.stderr.take())
        else {
            return finish(ch, 1, "Git error\n".into()).await;
        };

        let (mut read_half, write_half) = ch.split();
        let input = tokio::spawn(async move {
            let mut reader = read_half.make_reader();
            let _ = tokio::io::copy(&mut reader, &mut stdin).await;
        });
        let mut out = write_half.make_writer();
        let mut err_out = write_half.make_writer_ext(Some(1));
        let (_, _) = tokio::join!(tokio::io::copy(&mut stdout, &mut out), tokio::io::copy(&mut stderr, &mut err_out));
        let status = child.wait().await;
        input.abort();
        if let Some(before) = before {
            push::after_push(&self.api, &repo, self.user.as_ref(), &before, push_id.as_deref()).await;
        }
        let code = status.ok().and_then(|s| s.code()).unwrap_or(1) as u32;
        let _ = write_half.exit_status(code).await;
        let _ = write_half.eof().await;
        let _ = write_half.close().await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_git_commands() {
        assert_eq!(
            parse_command("git-upload-pack '/alice/app.git'"),
            Ok(("git-upload-pack".into(), "alice/app".into()))
        );
        assert_eq!(parse_command("git-receive-pack 'alice/app'"), Ok(("git-receive-pack".into(), "alice/app".into())));
        assert!(parse_command("git-upload-archive 'alice/app'").unwrap_err().starts_with("Unsupported command"));
        assert!(parse_command("git-upload-pack 'a/b/c'").unwrap_err().starts_with("Repository path"));
        assert_eq!(parse_command("ls -la /"), Err(String::new()));
    }

    #[test]
    fn host_key_survives_a_restart() {
        let dir = tempfile::tempdir().unwrap();
        let first = load_host_key(dir.path()).unwrap();
        let second = load_host_key(dir.path()).unwrap();
        assert_eq!(first.public_key(), second.public_key());
    }
}
