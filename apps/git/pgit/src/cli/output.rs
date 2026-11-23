use std::time::{SystemTime, UNIX_EPOCH};

use serde_json::Value;

pub fn print_json(v: &Value) {
    println!("{}", serde_json::to_string_pretty(v).unwrap_or_default());
}

/// Prints rows as columns that line up. The last column is not padded.
pub fn print_table(headers: &[&str], rows: &[Vec<String>]) {
    let mut widths: Vec<usize> = headers.iter().map(|h| h.chars().count()).collect();
    for row in rows {
        for (i, cell) in row.iter().enumerate() {
            widths[i] = widths[i].max(cell.chars().count());
        }
    }
    let line = |cells: Vec<&str>| {
        let mut out = String::new();
        for (i, cell) in cells.iter().enumerate() {
            if i + 1 == cells.len() {
                out.push_str(cell);
            } else {
                out.push_str(&format!("{cell:<w$}  ", w = widths[i]));
            }
        }
        println!("{}", out.trim_end());
    };
    line(headers.to_vec());
    for row in rows {
        line(row.iter().map(String::as_str).collect());
    }
}

/// A string field, or "" when it is missing.
pub fn s<'a>(v: &'a Value, key: &str) -> &'a str {
    v[key].as_str().unwrap_or("")
}

/// A number field as text, or "" when it is missing.
pub fn n(v: &Value, key: &str) -> String {
    v[key].as_i64().map(|x| x.to_string()).unwrap_or_default()
}

pub fn truncate(s: &str, max: usize) -> String {
    let line = s.lines().next().unwrap_or("");
    if line.chars().count() <= max && line.len() == s.trim_end().len() {
        return line.to_string();
    }
    let cut: String = line.chars().take(max.saturating_sub(3)).collect();
    format!("{cut}...")
}

pub fn short_sha(sha: &str) -> String {
    sha.chars().take(8).collect()
}

pub fn short_ref(r: &str) -> &str {
    r.strip_prefix("refs/heads/").or_else(|| r.strip_prefix("refs/tags/")).unwrap_or(r)
}

fn now() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0)
}

/// Unix seconds as "5m ago", or as a date when older than a month.
pub fn ago(ts: Option<i64>) -> String {
    let Some(ts) = ts.filter(|t| *t > 0) else { return String::new() };
    ago_from(ts, now())
}

fn ago_from(ts: i64, now: i64) -> String {
    let d = (now - ts).max(0);
    match d {
        0..60 => "just now".into(),
        60..3600 => format!("{}m ago", d / 60),
        3600..86400 => format!("{}h ago", d / 3600),
        86400..2_592_000 => format!("{}d ago", d / 86400),
        _ => date(ts),
    }
}

/// Unix seconds as YYYY-MM-DD (UTC).
fn date(ts: i64) -> String {
    // Civil-from-days algorithm by Howard Hinnant.
    let z = ts.div_euclid(86400) + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = yoe + era * 400 + i64::from(month <= 2);
    format!("{year:04}-{month:02}-{day:02}")
}

/// Run time of a job or pipeline, from its startedAt and finishedAt fields.
pub fn duration(v: &Value) -> String {
    let Some(start) = v["startedAt"].as_i64() else { return String::new() };
    let end = v["finishedAt"].as_i64().unwrap_or_else(now);
    let d = (end - start).max(0);
    if d < 60 {
        format!("{d}s")
    } else if d < 3600 {
        format!("{}m {}s", d / 60, d % 60)
    } else {
        format!("{}h {}m", d / 3600, d % 3600 / 60)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_dates() {
        assert_eq!(date(0), "1970-01-01");
        assert_eq!(date(1_795_430_000), "2026-11-23");
        assert_eq!(ago_from(100, 130), "just now");
        assert_eq!(ago_from(0, 7200), "2h ago");
        assert_eq!(ago_from(0, 5_000_000), "1970-01-01");
    }

    #[test]
    fn truncates_long_text() {
        assert_eq!(truncate("short", 10), "short");
        assert_eq!(truncate("a very long description", 10), "a very ...");
        assert_eq!(truncate("line one\nline two", 40), "line one...");
    }
}
