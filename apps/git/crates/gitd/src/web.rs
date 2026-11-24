//! The web app process. Its compiled binary is embedded, written to the data folder once per version and run on a
//! local port. In dev mode gitd runs `pnpm dev` in the web app's folder instead, for hot reload.

use std::io::Write;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::Duration;

use anyhow::Context;
use tokio::process::{Child, Command};

static WEB_ZST: &[u8] = include_bytes!(env!("PLAINGIT_WEB_ZST_PATH"));
const WEB_HASH: &str = env!("PLAINGIT_WEB_HASH");

pub enum Source {
    Embedded,
    /// The web app's source folder. gitd runs `pnpm dev` there.
    Dev(PathBuf),
}

/// Writes the embedded web binary to `<data>/web/plaingit-web-<hash>` unless it is already there, and removes
/// the binaries of older versions.
pub fn extract(data_dir: &Path) -> anyhow::Result<PathBuf> {
    if WEB_ZST.is_empty() {
        anyhow::bail!(
            "this plaingit binary was built without the web app. Run `pnpm build` in the repository, or start with --dev-web apps/web"
        );
    }
    let dir = data_dir.join("web");
    std::fs::create_dir_all(&dir)?;
    let name = format!("plaingit-web-{WEB_HASH}");
    let path = dir.join(&name);
    if path.exists() {
        return Ok(path);
    }
    // A temp file and a rename, so a second process never runs a half-written binary.
    let tmp = dir.join(format!(".{name}.{}.tmp", std::process::id()));
    {
        let mut file = std::fs::File::create(&tmp)?;
        zstd::stream::copy_decode(WEB_ZST, &mut file).context("unpack the web app")?;
        file.flush()?;
        file.set_permissions(std::fs::Permissions::from_mode(0o755))?;
    }
    std::fs::rename(&tmp, &path)?;
    release_embedded();
    for entry in std::fs::read_dir(&dir)?.flatten() {
        let other = entry.file_name().to_string_lossy().into_owned();
        if other.starts_with("plaingit-web-") && other != name {
            let _ = std::fs::remove_file(entry.path());
        }
    }
    Ok(path)
}

/// Unpacking pages the 44 MB blob into memory, and those pages would stay resident for the life of the
/// process. They are file-backed and read-only, so dropping them only costs a read from disk if they are
/// ever touched again. Only whole pages inside the blob are dropped, so neighbouring data is never affected.
fn release_embedded() {
    // SAFETY: sysconf has no preconditions.
    let page = unsafe { libc::sysconf(libc::_SC_PAGESIZE) };
    let Ok(page) = usize::try_from(page) else { return };
    if page == 0 {
        return;
    }
    let start = WEB_ZST.as_ptr() as usize;
    let first = start.div_ceil(page) * page;
    let last = (start + WEB_ZST.len()) / page * page;
    if last <= first {
        return;
    }
    // SAFETY: the range lies inside WEB_ZST, a read-only static that maps the binary file. Rust never
    // writes to it, so MADV_DONTNEED cannot lose data; the kernel reloads the pages from the file on access.
    unsafe {
        libc::madvise(first as *mut libc::c_void, last - first, libc::MADV_DONTNEED);
    }
}

pub fn spawn(source: &Source, data_dir: &Path, env: &[(String, String)], stdout: Stdio) -> anyhow::Result<Child> {
    let mut cmd = match source {
        Source::Embedded => Command::new(extract(data_dir)?),
        Source::Dev(dir) => {
            let mut cmd = Command::new("pnpm");
            cmd.arg("dev").current_dir(dir);
            cmd
        }
    };
    // PLAINGIT_* from the shell would override the resolved flags.
    for (key, _) in std::env::vars() {
        if key.starts_with("PLAINGIT_") {
            cmd.env_remove(key);
        }
    }
    cmd.envs(env.iter().map(|(k, v)| (k.as_str(), v.as_str())));
    cmd.stdin(Stdio::null()).stdout(stdout).stderr(Stdio::inherit());
    cmd.process_group(0);
    // SAFETY: prctl is async-signal-safe. The web process gets SIGTERM when gitd dies, even by SIGKILL.
    unsafe {
        cmd.pre_exec(|| {
            libc::prctl(libc::PR_SET_PDEATHSIG, libc::SIGTERM);
            Ok(())
        });
    }
    Ok(cmd.spawn()?)
}

/// Stops the web process group: SIGTERM, then SIGKILL after the grace time.
pub async fn stop(child: &mut Child, grace: Duration) {
    if let Some(pid) = child.id() {
        // SAFETY: plain kill(2) on the child's own process group.
        unsafe {
            libc::kill(-(pid as i32), libc::SIGTERM);
        }
        if tokio::time::timeout(grace, child.wait()).await.is_err() {
            unsafe {
                libc::kill(-(pid as i32), libc::SIGKILL);
            }
            let _ = child.wait().await;
        }
    }
}

pub fn free_port() -> anyhow::Result<u16> {
    let listener = std::net::TcpListener::bind("127.0.0.1:0")?;
    Ok(listener.local_addr()?.port())
}
