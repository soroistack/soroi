import type { Guide } from "~/features/docs/guide-types";

export const rustGuides: Guide[] = [
  {
    id: "rust",
    name: "Rust",
    group: "Rust",
    sdk: "none",
    summary:
      "Desktop apps, CLIs and servers. Panics, errors and bug reports from the people who use the app.",
    steps: [
      {
        title: "Add the crate",
        text: 'It comes from Git. Pin a commit with rev = "<commit>" instead of branch for repeatable builds. It needs no GUI crate.',
        code: {
          file: "Cargo.toml",
          language: "toml",
          code: `[dependencies]
soroi-monitor = { git = "https://github.com/soroistack/soroi", branch = "main" }`,
        },
      },
      {
        title: "Start it in main",
        text: 'A panic is saved in <state_dir>/reports/ and sent at the next start, so a crash never waits for the network. Set the app\'s "Send crash reports" setting before init: when it is off, nothing automatic is saved or sent.',
        code: {
          file: "src/main.rs",
          language: "rust",
          code: `fn main() {
    soroi_monitor::set_enabled(settings.send_crash_reports);
    soroi_monitor::init(soroi_monitor::Options {
        dsn: "{DSN}".into(),
        release: Some(concat!("my-app@", env!("CARGO_PKG_VERSION")).into()),
        environment: Some("production".into()),
        state_dir: state_dir(), // e.g. ~/.local/state/my-app
    });
    // ...
}`,
        },
      },
      {
        title: "Send errors and steps",
        text: 'Breadcrumbs show under "What happened before". Errors and messages go on a background thread, at most 30 a minute.',
        code: {
          language: "rust",
          code: `soroi_monitor::add_breadcrumb("sync", "pulled 12 notes");

if let Err(error) = save(&note) {
    soroi_monitor::capture_error(&error);
}

soroi_monitor::capture_message("Sync gave up after 5 tries", soroi_monitor::Level::Warning);`,
        },
      },
      {
        title: "Add Report a bug",
        text: "send_report works even when crash reports are off. It adds the release, the OS, the breadcrumbs and the last error, so the report links to its issue. It blocks for up to 8 seconds: call it off the UI thread. Reports show on the project's Reports tab.",
        code: {
          language: "rust",
          code: `std::thread::spawn(move || {
    let sent = soroi_monitor::send_report(soroi_monitor::Report {
        message: text,
        email: Some(email).filter(|e| !e.is_empty()),
    });
    // Show "Thanks" or the error in the app.
});`,
        },
      },
    ],
  },
];
