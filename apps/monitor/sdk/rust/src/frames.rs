use std::backtrace::Backtrace;
use std::path::Path;

use serde_json::{json, Value};

/// One stack frame in the protocol shape (`features/events/protocol.ts`).
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct Frame {
    pub file: String,
    pub function: Option<String>,
    pub line: Option<u32>,
    pub column: Option<u32>,
}

impl Frame {
    pub fn in_app(&self) -> bool {
        let file = &self.file;
        let function = self.function.as_deref().unwrap_or("");
        let library_file = file == "<unknown>"
            || file.starts_with("/rustc/")
            || file.contains("/.cargo/registry/")
            || file.contains("/.cargo/git/")
            || file.contains("\\.cargo\\registry\\")
            || file.contains("/rustlib/");
        let library_function = [
            "std::", "core::", "alloc::", "<std::", "<core::", "<alloc::",
        ]
        .iter()
        .any(|prefix| function.starts_with(prefix));
        !library_file && !library_function
    }

    pub fn to_json(&self, with_context: bool) -> Value {
        let in_app = self.in_app();
        let context = if with_context && in_app {
            self.line.and_then(|line| source_context(&self.file, line))
        } else {
            None
        };
        json!({
            "file": self.file,
            "function": self.function,
            "line": self.line,
            "column": self.column,
            "inApp": in_app,
            "context": context,
        })
    }
}

/// Replaces /home/<user>, /Users/<user> and C:\Users\<user> with ~, so reports do not name the person.
pub(crate) fn scrub_home(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    loop {
        let found = [("/home/", '/'), ("/Users/", '/'), (":\\Users\\", '\\')]
            .iter()
            .filter_map(|(marker, sep)| rest.find(marker).map(|at| (at, *marker, *sep)))
            .min_by_key(|(at, _, _)| *at);
        let Some((at, marker, sep)) = found else {
            out.push_str(rest);
            return out;
        };
        let user_start = at + marker.len();
        let user_len = rest[user_start..]
            .find(|c: char| c == sep || c.is_whitespace() || matches!(c, '"' | '\'' | ':' | ')'))
            .unwrap_or(rest.len() - user_start);
        if user_len == 0 {
            out.push_str(&rest[..user_start]);
            rest = &rest[user_start..];
            continue;
        }
        // A Windows path keeps nothing of the drive letter: C:\Users\ann\x -> ~\x.
        let start = if marker.starts_with(':') {
            at.saturating_sub(1)
        } else {
            at
        };
        out.push_str(&rest[..start]);
        out.push('~');
        rest = &rest[user_start + user_len..];
    }
}

/// Full backtraces name symbols like `0x55db2c7ce3ff - demo[af770c86aebe8b]::main` or
/// `demo::main::h0123456789abcdef`. Both become `demo::main`.
fn clean_name(raw: &str) -> String {
    let mut name = raw.trim();
    if let Some((address, rest)) = name.split_once(" - ") {
        if address.starts_with("0x") {
            name = rest.trim();
        }
    }
    if let Some(at) = name.rfind("::h") {
        if name.len() - at == 19 && name[at + 3..].chars().all(|c| c.is_ascii_hexdigit()) {
            name = &name[..at];
        }
    }
    let mut out = String::with_capacity(name.len());
    let mut rest = name;
    while let Some(open) = rest.find('[') {
        let hash = rest[open + 1..].split(']').next().unwrap_or("");
        let is_hash = !hash.is_empty()
            && rest[open + 1..].contains(']')
            && hash.chars().all(|c| c.is_ascii_hexdigit());
        out.push_str(&rest[..open]);
        if is_hash {
            rest = &rest[open + hash.len() + 2..];
        } else {
            out.push('[');
            rest = &rest[open + 1..];
        }
    }
    out.push_str(rest);
    out
}

/// Parses the text of `format!("{backtrace:#}")`. The newest call comes first.
pub(crate) fn parse_backtrace(text: &str) -> Vec<Frame> {
    let mut frames: Vec<Frame> = Vec::new();
    for raw in text.lines() {
        let line = raw.trim();
        if line.is_empty() {
            continue;
        }
        if let Some(location) = line.strip_prefix("at ") {
            if let Some(frame) = frames.last_mut() {
                let (file, line, column) = split_location(location);
                frame.file = scrub_home(file);
                frame.line = line;
                frame.column = column;
            }
            continue;
        }
        // "12: name" starts a frame. An inlined function follows on its own line without a number.
        let name = match line.split_once(": ") {
            Some((number, name)) if number.chars().all(|c| c.is_ascii_digit()) => name,
            _ => line,
        };
        frames.push(Frame {
            file: "<unknown>".into(),
            function: Some(clean_name(name)).filter(|name| name != "<unknown>"),
            line: None,
            column: None,
        });
    }
    frames
}

fn split_location(location: &str) -> (&str, Option<u32>, Option<u32>) {
    let mut parts = location.rsplitn(3, ':');
    let last = parts.next();
    let middle = parts.next();
    let first = parts.next();
    match (
        first,
        middle.and_then(|m| m.parse().ok()),
        last.and_then(|l| l.parse().ok()),
    ) {
        (Some(file), Some(line), Some(column)) => (file, Some(line), Some(column)),
        _ => match location.rsplit_once(':') {
            Some((file, line)) if line.parse::<u32>().is_ok() => (file, line.parse().ok(), None),
            _ => (location, None, None),
        },
    }
}

const PANIC_MACHINERY: &[&str] = &[
    "std::panicking::",
    "core::panicking::",
    "std::panic::panic_any",
    "std::rt::begin_panic",
    "rust_begin_unwind",
    "__rustc::rust_begin_unwind",
    "std::sys::backtrace::__rust_end_short_backtrace",
    "std::sys_common::backtrace::__rust_end_short_backtrace",
];

const CAPTURE_MACHINERY: &[&str] = &[
    "std::backtrace",
    "<std::backtrace",
    "backtrace::",
    "soroi_monitor::",
    "<alloc::boxed::Box<F,A> as core::ops::function::Fn",
];

fn starts_with_any(frame: &Frame, prefixes: &[&str]) -> bool {
    let name = frame.function.as_deref().unwrap_or("");
    prefixes.iter().any(|prefix| name.starts_with(prefix))
}

/// Drops the frames of the panic hook and of the panic runtime, so the code that panicked is on top.
pub(crate) fn trim_panic_frames(frames: Vec<Frame>) -> Vec<Frame> {
    let mut seen_panic = false;
    let mut cut = 0;
    for (index, frame) in frames.iter().enumerate() {
        if starts_with_any(frame, PANIC_MACHINERY) {
            seen_panic = true;
            cut = index + 1;
        } else if seen_panic {
            break;
        }
    }
    finish(frames.into_iter().skip(cut).collect())
}

/// Drops the frames of `capture_error` itself.
pub(crate) fn trim_capture_frames(frames: Vec<Frame>) -> Vec<Frame> {
    let cut = frames
        .iter()
        .take_while(|frame| starts_with_any(frame, CAPTURE_MACHINERY))
        .count();
    finish(frames.into_iter().skip(cut).collect())
}

fn finish(frames: Vec<Frame>) -> Vec<Frame> {
    // A stripped release build has no symbols. Frames without any name or file only add noise.
    frames
        .into_iter()
        .filter(|frame| frame.function.is_some() || frame.file != "<unknown>")
        .take(50)
        .collect()
}

pub(crate) fn capture() -> Vec<Frame> {
    parse_backtrace(&format!("{:#}", Backtrace::force_capture()))
}

/// Puts the panic location on top. Stripped builds have no other frame with a file and line.
pub(crate) fn with_location(
    mut frames: Vec<Frame>,
    file: &str,
    line: u32,
    column: u32,
) -> Vec<Frame> {
    let file = scrub_home(file);
    let same = frames.iter().position(|frame| {
        frame.line == Some(line) && (frame.file.ends_with(&file) || file.ends_with(&frame.file))
    });
    let function = same.and_then(|at| frames.remove(at).function);
    frames.insert(
        0,
        Frame {
            file,
            function,
            line: Some(line),
            column: Some(column),
        },
    );
    frames.truncate(50);
    frames
}

/// The lines around `line` when the source file is on this machine, like in a dev build.
fn source_context(file: &str, line: u32) -> Option<Value> {
    let path = match file.strip_prefix("~/") {
        Some(rest) => std::env::var_os("HOME").map(|home| Path::new(&home).join(rest))?,
        None => Path::new(file).to_path_buf(),
    };
    let meta = std::fs::metadata(&path).ok()?;
    if !meta.is_file() || meta.len() > 2_000_000 {
        return None;
    }
    let text = std::fs::read_to_string(&path).ok()?;
    let lines: Vec<&str> = text.lines().collect();
    let index = (line as usize).checked_sub(1)?;
    let current = lines.get(index)?;
    let cut = |s: &&str| s.chars().take(500).collect::<String>();
    Some(json!({
        "pre": lines[index.saturating_sub(5)..index].iter().map(cut).collect::<Vec<_>>(),
        "line": cut(current),
        "post": lines[index + 1..(index + 6).min(lines.len())].iter().map(cut).collect::<Vec<_>>(),
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    const PANIC_TRACE: &str = "   0: std::backtrace_rs::backtrace::libunwind::trace
             at /rustc/abc/library/std/src/../../backtrace/src/backtrace/libunwind.rs:117:9
   1: std::backtrace::Backtrace::create
             at /rustc/abc/library/std/src/backtrace.rs:331:13
   2: soroi_monitor::panic_hook::h0123456789abcdef
             at /home/ann/soroi/apps/monitor/sdk/rust/src/lib.rs:200:22
   3: <alloc::boxed::Box<F,A> as core::ops::function::Fn<Args>>::call
             at /rustc/abc/library/alloc/src/boxed.rs:1999:9
   4: std::panicking::rust_panic_with_hook
             at /rustc/abc/library/std/src/panicking.rs:841:13
   5: __rustc::rust_begin_unwind
             at /rustc/abc/library/std/src/panicking.rs:697:5
   6: core::panicking::panic_fmt
             at /rustc/abc/library/core/src/panicking.rs:75:14
   7: core::result::unwrap_failed
             at /rustc/abc/library/core/src/result.rs:1761:5
   8: dayglass::load_settings
             at /home/ann/Code/dayglass/src/settings.rs:42:10
      dayglass::main
             at /home/ann/Code/dayglass/src/main.rs:9:5
   9: std::rt::lang_start::{{closure}}
             at /rustc/abc/library/std/src/rt.rs:206:18
  10: std::panicking::catch_unwind
             at /rustc/abc/library/std/src/panicking.rs:552:40
  11: main
  12: __libc_start_main
  13: _start
";

    #[test]
    fn keeps_the_frames_below_the_panic() {
        let frames = trim_panic_frames(parse_backtrace(PANIC_TRACE));
        let names: Vec<_> = frames.iter().map(|f| f.function.clone().unwrap()).collect();
        assert_eq!(
            names[..4],
            [
                "core::result::unwrap_failed",
                "dayglass::load_settings",
                "dayglass::main",
                "std::rt::lang_start::{{closure}}"
            ]
        );
        assert_eq!(frames[1].file, "~/Code/dayglass/src/settings.rs");
        assert_eq!(frames[1].line, Some(42));
        assert_eq!(frames[1].column, Some(10));
        assert!(frames[1].in_app());
        assert!(!frames[0].in_app());
    }

    #[test]
    fn puts_the_panic_location_on_top() {
        let frames = trim_panic_frames(parse_backtrace(PANIC_TRACE));
        let frames = with_location(frames, "/home/ann/Code/dayglass/src/settings.rs", 42, 10);
        assert_eq!(
            frames[0].function.as_deref(),
            Some("dayglass::load_settings")
        );
        assert_eq!(frames.iter().filter(|f| f.line == Some(42)).count(), 1);
    }

    #[test]
    fn a_stripped_build_keeps_only_the_location() {
        let trace = "   0: <unknown>\n   1: <unknown>\n   2: main\n";
        let frames = with_location(
            trim_panic_frames(parse_backtrace(trace)),
            "src/main.rs",
            3,
            1,
        );
        assert_eq!(frames[0].file, "src/main.rs");
        assert_eq!(frames[0].function, None);
        assert_eq!(frames.len(), 2);
    }

    #[test]
    fn cleans_the_names_of_a_full_backtrace() {
        let trace = "   3:     0x559f2887b595 - <std[68c81ae915296b05]::backtrace::Backtrace>::force_capture
                               at /rustc/58cf/library/std/src/backtrace.rs:312:9
   4:     0x559f2886568a - soroi_monitor[822d65ddfa470172]::capture_error::<std[68c81ae915296b05]::io::error::Error>
                               at /home/ann/soroi/sdk/rust/src/lib.rs:1:22
   5:     0x559f288657ce - btp[822d65ddfa470172]::outer
                               at /home/ann/btp/src/main.rs:2:31
  20:     0x559f288657ee - main
  24:                0x0 - <unknown>
";
        let frames = trim_capture_frames(parse_backtrace(trace));
        let names: Vec<_> = frames.iter().map(|f| f.function.as_deref()).collect();
        assert_eq!(names, [Some("btp::outer"), Some("main")]);
        assert_eq!(frames[0].file, "~/btp/src/main.rs");
        assert_eq!(clean_name("a::b[x]::c::h0123456789abcdef"), "a::b[x]::c");
    }

    #[test]
    fn scrubs_home_folders() {
        assert_eq!(scrub_home("/home/ann/x.rs"), "~/x.rs");
        assert_eq!(scrub_home("open /Users/ann/x: failed"), "open ~/x: failed");
        assert_eq!(scrub_home("cd /home/ann: denied"), "cd ~: denied");
        assert_eq!(scrub_home("C:\\Users\\ann\\app\\x.rs"), "~\\app\\x.rs");
        assert_eq!(scrub_home("/home/"), "/home/");
        assert_eq!(scrub_home("no path"), "no path");
    }
}
