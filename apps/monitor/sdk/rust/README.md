# soroi-monitor

Soroi Monitor for Rust apps: panics, errors and bug reports. No GUI crates. HTTP goes through `ureq` with rustls.

```toml
[dependencies]
soroi-monitor = { git = "https://github.com/soroistack/soroi", rev = "<commit>" }
```

```rust
soroi_monitor::set_enabled(settings.send_crash_reports); // before init
soroi_monitor::init(soroi_monitor::Options {
    dsn: "https://<key>@monitor.soroi.dev/<project>".into(),
    release: Some(concat!("my-app@", env!("CARGO_PKG_VERSION")).into()),
    environment: Some("production".into()),
    state_dir: state_dir, // e.g. ~/.local/state/my-app
});

soroi_monitor::add_breadcrumb("sync", "pulled 12 notes");
soroi_monitor::capture_error(&error);
soroi_monitor::capture_message("Sync gave up", soroi_monitor::Level::Warning);

// "Report a bug": works even when crash reports are off. Blocks up to 8 s.
soroi_monitor::send_report(soroi_monitor::Report { message, email: None })?;
```

- A panic is written to `<state_dir>/reports/` (no network in the hook) and sent by the next `init` on a background thread. Then the file is deleted.
- `set_enabled(false)`: nothing automatic is queued or sent, and waiting panics are deleted.
- Paths under `/home/<user>`, `/Users/<user>` and `C:\Users\<user>` become `~`.
- The panic location is the top frame, so stripped release builds still show file and line.
- At most 30 events and 5 bug reports a minute. `SOROI_MONITOR_DEBUG=1` logs what it sends.

Try it against a project: `SOROI_MONITOR_DSN=<dsn> cargo run --example demo -- panic`, then `-- report` (it sends the queued panic and links the report to it).

The full guide is on `/docs/rust` of Soroi Monitor.
