/// The parts of a DSN like `https://<key>@monitor.soroi.dev/<project>`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct Dsn {
    pub key: String,
    pub events_url: String,
    pub reports_url: String,
}

/// Parses a DSN the same way as `parseDsn` in the JS SDK.
pub(crate) fn parse_dsn(dsn: &str) -> Option<Dsn> {
    let dsn = dsn.trim();
    let (scheme, rest) = dsn.split_once("://")?;
    if scheme != "http" && scheme != "https" {
        return None;
    }
    let (key, rest) = rest.split_once('@')?;
    if key.is_empty() || key.contains('/') {
        return None;
    }
    let (host, project) = rest.split_once('/')?;
    let project = project.strip_suffix('/').unwrap_or(project);
    let valid_project = !project.is_empty()
        && project
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-');
    if host.is_empty() || !valid_project {
        return None;
    }
    let base = format!("{scheme}://{host}/api/{project}");
    Some(Dsn {
        key: key.to_string(),
        events_url: format!("{base}/events"),
        reports_url: format!("{base}/reports"),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_a_dsn() {
        let dsn = parse_dsn("https://abc123@monitor.soroi.dev/soroi-notes").unwrap();
        assert_eq!(dsn.key, "abc123");
        assert_eq!(
            dsn.events_url,
            "https://monitor.soroi.dev/api/soroi-notes/events"
        );
        assert_eq!(
            dsn.reports_url,
            "https://monitor.soroi.dev/api/soroi-notes/reports"
        );
    }

    #[test]
    fn accepts_a_port_and_a_trailing_slash() {
        let dsn = parse_dsn(" http://k@localhost:3060/shop/ ").unwrap();
        assert_eq!(dsn.events_url, "http://localhost:3060/api/shop/events");
    }

    #[test]
    fn refuses_broken_dsns() {
        for dsn in [
            "",
            "monitor.soroi.dev/shop",
            "ftp://k@host/shop",
            "https://host/shop",
            "https://k@host/",
            "https://k@host/a/b",
        ] {
            assert_eq!(parse_dsn(dsn), None, "{dsn}");
        }
    }
}
