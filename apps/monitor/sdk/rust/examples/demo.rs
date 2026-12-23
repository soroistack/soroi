//! Sends an error, a bug report or a panic to a project.
//! SOROI_MONITOR_DSN=https://<key>@<host>/<project> cargo run --example demo -- panic
//! A panic is sent on the next run, e.g. `cargo run --example demo -- flush`.

fn read_settings(path: &str) -> Result<String, std::io::Error> {
    std::fs::read_to_string(path)
}

fn main() {
    let dsn = std::env::var("SOROI_MONITOR_DSN").expect("set SOROI_MONITOR_DSN");
    let state_dir = std::env::temp_dir().join("soroi-monitor-demo");
    soroi_monitor::init(soroi_monitor::Options {
        dsn,
        release: Some(concat!("demo@", env!("CARGO_PKG_VERSION")).into()),
        environment: Some("development".into()),
        state_dir,
    });
    soroi_monitor::add_breadcrumb("app", "started");
    match std::env::args().nth(1).as_deref().unwrap_or("error") {
        "error" => {
            if let Err(error) = read_settings("/nonexistent/settings.toml") {
                println!("sent {:?}", soroi_monitor::capture_error(&error));
            }
        }
        "report" => {
            let sent = soroi_monitor::send_report(soroi_monitor::Report {
                message: "The demo did something odd.".into(),
                email: Some("demo@example.com".into()),
            });
            println!(
                "report: {sent:?}, last event {:?}",
                soroi_monitor::last_event_id()
            );
        }
        "panic" => {
            soroi_monitor::add_breadcrumb("ui", "clicked Save");
            let pages: Vec<u32> = Vec::new();
            let first = pages.first().copied();
            println!("{}", first.unwrap());
        }
        _ => {}
    }
    // The send threads need a moment before the process ends.
    std::thread::sleep(std::time::Duration::from_secs(2));
}
