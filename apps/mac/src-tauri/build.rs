use std::{env, fs, path::Path};

// The app list lives in @soroi/suite. This reads it at build time, so the Mac app menu never drifts from the web.
const SUITE_APPS: &str = "../../../packages/suite/src/apps.ts";

fn main() {
  println!("cargo:rerun-if-changed={SUITE_APPS}");
  let source = fs::read_to_string(SUITE_APPS).expect("read packages/suite/src/apps.ts");

  let live_block = source
    .split("liveApps")
    .nth(1)
    .and_then(|rest| rest.split("]);").next())
    .expect("liveApps set in apps.ts");
  let live = quoted(live_block);

  let mut apps = String::from("pub const SUITE_APPS: &[SuiteApp] = &[\n");
  let mut count = 0;
  for line in source.lines().map(str::trim) {
    if !line.starts_with("{ id: ") {
      continue;
    }
    let id = field(line, "id");
    let name = field(line, "name");
    let subdomain = field(line, "subdomain");
    let dev_port: u16 = line
      .split("devPort:")
      .nth(1)
      .and_then(|rest| rest.trim().trim_end_matches(['}', ',', ' ']).parse().ok())
      .expect("devPort");
    let is_live = id == "account" || live.contains(&id);
    apps.push_str(&format!(
      "  SuiteApp {{ id: {id:?}, name: {name:?}, subdomain: {subdomain:?}, dev_port: {dev_port}, live: {is_live} }},\n"
    ));
    count += 1;
  }
  apps.push_str("];\n");
  assert!(count >= 5, "found only {count} apps in {SUITE_APPS}");

  let out = Path::new(&env::var("OUT_DIR").unwrap()).join("suite_apps.rs");
  fs::write(out, apps).unwrap();

  tauri_build::build();
}

fn field(line: &str, name: &str) -> String {
  let start = line.find(&format!("{name}: \"")).expect(name) + name.len() + 3;
  let end = start + line[start..].find('"').unwrap();
  line[start..end].to_string()
}

fn quoted(text: &str) -> Vec<String> {
  text.split('"').skip(1).step_by(2).map(str::to_string).collect()
}
