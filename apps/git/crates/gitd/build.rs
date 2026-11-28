//! Embeds the compiled web app (`apps/web/dist/plaingit-web.zst`, made by `pnpm --filter plaingit-web build`).
//! PLAINGIT_WEB_ZST names another file. Without the file, the binary still builds and runs only with --dev-web.

use std::path::PathBuf;

use sha2::{Digest, Sha256};

fn main() {
    println!("cargo:rerun-if-env-changed=PLAINGIT_WEB_ZST");
    let manifest = PathBuf::from(std::env::var("CARGO_MANIFEST_DIR").expect("cargo sets CARGO_MANIFEST_DIR"));
    let source = std::env::var("PLAINGIT_WEB_ZST")
        .map(PathBuf::from)
        .unwrap_or_else(|_| manifest.join("../../apps/web/dist/plaingit-web.zst"));
    println!("cargo:rerun-if-changed={}", source.display());

    let (path, bytes) = match std::fs::read(&source) {
        Ok(bytes) => (source.canonicalize().expect("the web binary path resolves"), bytes),
        Err(_) => {
            let empty = PathBuf::from(std::env::var("OUT_DIR").expect("cargo sets OUT_DIR")).join("no-web.zst");
            std::fs::write(&empty, b"").expect("write the empty placeholder");
            (empty, Vec::new())
        }
    };
    let hash = Sha256::digest(&bytes);
    let short: String = hash.iter().take(8).map(|b| format!("{b:02x}")).collect();
    println!("cargo:rustc-env=PLAINGIT_WEB_ZST_PATH={}", path.display());
    println!("cargo:rustc-env=PLAINGIT_WEB_HASH={short}");
}
