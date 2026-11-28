//! Command line flags with the same rules as Go's `flag` package, so `plaingit serve` keeps its old command line:
//! `-name value`, `--name value`, `--name=value`, and bare `--name` for booleans. Parsing stops at the first argument
//! that is not a flag.

use std::collections::BTreeMap;
use std::time::Duration;

pub struct Flag {
    pub name: &'static str,
    pub env: Option<&'static str>,
    pub default: &'static str,
    pub help: &'static str,
    pub kind: Kind,
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Text,
    Bool,
    Int,
    Duration,
}

pub struct Parsed {
    values: BTreeMap<&'static str, String>,
}

impl Parsed {
    pub fn text(&self, name: &str) -> String {
        self.values.get(name).cloned().unwrap_or_default()
    }

    pub fn bool(&self, name: &str) -> bool {
        matches!(self.text(name).as_str(), "1" | "true" | "t" | "TRUE" | "True" | "T")
    }

    pub fn int(&self, name: &str) -> i64 {
        self.text(name).parse().unwrap_or(0)
    }

    pub fn duration(&self, name: &str) -> Duration {
        parse_duration(&self.text(name)).unwrap_or_default()
    }
}

pub enum Outcome {
    Parsed(Parsed),
    Help(String),
    Error(String),
}

/// Reads the flags. A flag's env variable is its default, as in the Go server.
pub fn parse(command: &str, flags: &[Flag], args: &[String]) -> Outcome {
    let mut values = BTreeMap::new();
    for f in flags {
        let from_env = f.env.and_then(|e| std::env::var(e).ok()).filter(|v| !v.is_empty());
        let value = match (f.kind, from_env) {
            // Go's server reads PLAINGIT_OPEN_SIGNUP as on only when it is "1".
            (Kind::Bool, Some(v)) => if v == "1" { "true" } else { "false" }.to_string(),
            (_, Some(v)) => v,
            (_, None) => f.default.to_string(),
        };
        values.insert(f.name, value);
    }

    let mut i = 0;
    while i < args.len() {
        let arg = &args[i];
        if arg == "--" {
            break;
        }
        let Some(stripped) = arg.strip_prefix("--").or_else(|| arg.strip_prefix('-')) else { break };
        if stripped.is_empty() {
            break;
        }
        let (name, inline) = match stripped.split_once('=') {
            Some((n, v)) => (n, Some(v.to_string())),
            None => (stripped, None),
        };
        if name == "h" || name == "help" {
            return Outcome::Help(usage(command, flags));
        }
        let Some(flag) = flags.iter().find(|f| f.name == name) else {
            return Outcome::Error(format!("flag provided but not defined: -{name}\n{}", usage(command, flags)));
        };
        let value = match (flag.kind, inline) {
            (_, Some(v)) => v,
            (Kind::Bool, None) => "true".to_string(),
            (_, None) => {
                i += 1;
                match args.get(i) {
                    Some(v) => v.clone(),
                    None => {
                        return Outcome::Error(format!("flag needs an argument: -{name}\n{}", usage(command, flags)));
                    }
                }
            }
        };
        let valid = match flag.kind {
            Kind::Bool => matches!(
                value.as_str(),
                "1" | "0" | "t" | "f" | "T" | "F" | "true" | "false" | "TRUE" | "FALSE" | "True" | "False"
            ),
            Kind::Int => value.parse::<i64>().is_ok(),
            Kind::Duration => parse_duration(&value).is_some(),
            Kind::Text => true,
        };
        if !valid {
            return Outcome::Error(format!("invalid value {value:?} for flag -{name}\n{}", usage(command, flags)));
        }
        values.insert(flag.name, value);
        i += 1;
    }
    Outcome::Parsed(Parsed { values })
}

pub fn usage(command: &str, flags: &[Flag]) -> String {
    let mut out = format!("Usage of {command}:\n");
    for f in flags {
        let arg = match f.kind {
            Kind::Bool => "",
            Kind::Int => " int",
            Kind::Duration => " duration",
            Kind::Text => " string",
        };
        out.push_str(&format!("  -{}{arg}\n    \t{}", f.name, f.help));
        if !f.default.is_empty() && f.default != "false" && f.default != "0" {
            let shown = if f.kind == Kind::Text { format!("{:?}", f.default) } else { f.default.to_string() };
            out.push_str(&format!(" (default {shown})"));
        }
        out.push('\n');
    }
    out
}

/// Parses Go durations such as "10m", "1h30m", "90s" and "500ms".
pub fn parse_duration(s: &str) -> Option<Duration> {
    if s == "0" {
        return Some(Duration::ZERO);
    }
    let mut rest = s;
    let mut total = 0f64;
    if rest.is_empty() {
        return None;
    }
    while !rest.is_empty() {
        let num_len = rest.find(|c: char| !(c.is_ascii_digit() || c == '.')).unwrap_or(rest.len());
        if num_len == 0 {
            return None;
        }
        let number: f64 = rest[..num_len].parse().ok()?;
        rest = &rest[num_len..];
        let unit_len = rest.find(|c: char| c.is_ascii_digit() || c == '.').unwrap_or(rest.len());
        let seconds = match &rest[..unit_len] {
            "ns" => 1e-9,
            "us" | "µs" => 1e-6,
            "ms" => 1e-3,
            "s" => 1.0,
            "m" => 60.0,
            "h" => 3600.0,
            _ => return None,
        };
        total += number * seconds;
        rest = &rest[unit_len..];
    }
    Some(Duration::from_secs_f64(total))
}

#[cfg(test)]
mod tests {
    use super::*;

    const FLAGS: &[Flag] = &[
        Flag { name: "data", env: None, default: "./data", help: "data folder", kind: Kind::Text },
        Flag { name: "open-signup", env: None, default: "false", help: "open", kind: Kind::Bool },
        Flag { name: "mirror-interval", env: None, default: "10m", help: "interval", kind: Kind::Duration },
    ];

    fn args(list: &[&str]) -> Vec<String> {
        list.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn reads_go_style_flags() {
        let Outcome::Parsed(p) =
            parse("serve", FLAGS, &args(&["-data", "/x", "--open-signup", "--mirror-interval=1h30m"]))
        else {
            panic!("parse failed")
        };
        assert_eq!(p.text("data"), "/x");
        assert!(p.bool("open-signup"));
        assert_eq!(p.duration("mirror-interval"), Duration::from_secs(5400));
    }

    #[test]
    fn keeps_defaults_and_refuses_unknown_flags() {
        let Outcome::Parsed(p) = parse("serve", FLAGS, &[]) else { panic!("parse failed") };
        assert_eq!(p.text("data"), "./data");
        assert!(!p.bool("open-signup"));
        assert_eq!(p.duration("mirror-interval"), Duration::from_secs(600));
        assert!(matches!(parse("serve", FLAGS, &args(&["--nope"])), Outcome::Error(_)));
        assert!(matches!(parse("serve", FLAGS, &args(&["--mirror-interval", "soon"])), Outcome::Error(_)));
        assert!(matches!(parse("serve", FLAGS, &args(&["-h"])), Outcome::Help(_)));
    }

    #[test]
    fn parses_durations() {
        assert_eq!(parse_duration("500ms"), Some(Duration::from_millis(500)));
        assert_eq!(parse_duration("2s"), Some(Duration::from_secs(2)));
        assert_eq!(parse_duration("1.5h"), Some(Duration::from_secs(5400)));
        assert_eq!(parse_duration("x"), None);
        assert_eq!(parse_duration(""), None);
    }
}
