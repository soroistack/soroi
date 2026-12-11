use std::collections::BTreeMap;
use std::sync::OnceLock;

/// `os` (name and version when known) and `arch`, e.g. "Arch Linux" and "x86_64".
pub(crate) fn tags() -> &'static BTreeMap<String, String> {
    static TAGS: OnceLock<BTreeMap<String, String>> = OnceLock::new();
    TAGS.get_or_init(|| {
        let mut tags = BTreeMap::new();
        tags.insert("os".into(), os_name());
        tags.insert("arch".into(), std::env::consts::ARCH.into());
        tags
    })
}

#[cfg(target_os = "linux")]
fn os_name() -> String {
    std::fs::read_to_string("/etc/os-release")
        .ok()
        .and_then(|text| {
            text.lines()
                .find_map(|line| line.strip_prefix("PRETTY_NAME="))
                .map(|name| name.trim_matches('"').to_string())
        })
        .unwrap_or_else(|| "Linux".into())
}

#[cfg(target_os = "macos")]
fn os_name() -> String {
    std::process::Command::new("sw_vers")
        .arg("-productVersion")
        .output()
        .ok()
        .and_then(|out| String::from_utf8(out.stdout).ok())
        .map(|version| format!("macOS {}", version.trim()))
        .unwrap_or_else(|| "macOS".into())
}

#[cfg(not(any(target_os = "linux", target_os = "macos")))]
fn os_name() -> String {
    match std::env::consts::OS {
        "windows" => "Windows".into(),
        other => other.into(),
    }
}
