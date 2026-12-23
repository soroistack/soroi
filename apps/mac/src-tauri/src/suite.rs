use url::Url;

pub struct SuiteApp {
  pub id: &'static str,
  pub name: &'static str,
  pub subdomain: &'static str,
  pub dev_port: u16,
  pub live: bool,
}

include!(concat!(env!("OUT_DIR"), "/suite_apps.rs"));

pub const DEFAULT_APP: &str = "issues";

#[derive(Clone)]
pub struct Suite {
  domain: String,
}

impl Suite {
  pub fn new(domain: impl Into<String>) -> Self {
    Self { domain: domain.into() }
  }

  /// `SOROI_DOMAIN=soroi.localhost` points the app at the local dev servers.
  pub fn from_env() -> Self {
    Self::new(std::env::var("SOROI_DOMAIN").unwrap_or_else(|_| "soroi.dev".into()))
  }

  pub fn domain(&self) -> &str {
    &self.domain
  }

  pub fn is_local(&self) -> bool {
    self.domain == "localhost" || self.domain.ends_with(".localhost")
  }

  /// Production shows the live apps. Local dev shows every app, like the web switcher.
  pub fn apps(&self) -> Vec<&'static SuiteApp> {
    SUITE_APPS.iter().filter(|app| app.live || self.is_local()).collect()
  }

  pub fn app(&self, id: &str) -> Option<&'static SuiteApp> {
    self.apps().into_iter().find(|app| app.id == id || app.subdomain == id)
  }

  pub fn app_url(&self, app: &SuiteApp, path_and_query: &str) -> Url {
    let origin = if self.is_local() {
      format!("http://{}.{}:{}", app.subdomain, self.domain, app.dev_port)
    } else {
      format!("https://{}.{}", app.subdomain, self.domain)
    };
    Url::parse(&origin).unwrap().join(path_and_query).unwrap()
  }

  pub fn home(&self) -> Url {
    self.app_url(self.app(DEFAULT_APP).unwrap(), "/")
  }

  pub fn new_issue_url(&self) -> Url {
    self.app_url(self.app("issues").unwrap(), "/?new=true")
  }

  pub fn is_suite_url(&self, url: &Url) -> bool {
    let Some(host) = url.host_str() else { return false };
    let scheme_ok = if self.is_local() { url.scheme() == "http" } else { url.scheme() == "https" };
    scheme_ok && (host == self.domain || host.ends_with(&format!(".{}", self.domain)))
  }

  /// Pages that stay in the app window. Google and GitHub sign-in must finish here to set the session cookie.
  pub fn stays_in_window(&self, url: &Url) -> bool {
    if self.is_suite_url(url) {
      return true;
    }
    match url.host_str() {
      Some("accounts.google.com") => true,
      Some("github.com") => ["/login", "/session", "/sessions"].iter().any(|p| url.path().starts_with(p)),
      _ => false,
    }
  }

  /// Turns `soroi://issues/KAA-12` or `soroi://notes/some/page` into a page URL.
  /// A suite page URL passed on the command line opens as is.
  pub fn deep_link(&self, link: &str) -> Option<Url> {
    let url = Url::parse(link).ok()?;
    if self.is_suite_url(&url) {
      return Some(url);
    }
    if url.scheme() != "soroi" {
      return None;
    }
    let app = self.app(url.host_str()?)?;
    let path = url.path();
    let issue = path.trim_matches('/');
    let page = if app.id == "issues" && is_issue_ref(issue) {
      format!("/issue/{issue}")
    } else {
      match url.query() {
        Some(query) => format!("{}?{query}", if path.is_empty() { "/" } else { path }),
        None => if path.is_empty() { "/".into() } else { path.into() },
      }
    };
    Some(self.app_url(app, &page))
  }
}

fn is_issue_ref(text: &str) -> bool {
  let Some((team, number)) = text.split_once('-') else { return false };
  !team.is_empty()
    && team.chars().all(|c| c.is_ascii_alphanumeric())
    && !number.is_empty()
    && number.chars().all(|c| c.is_ascii_digit())
}

#[cfg(test)]
mod tests {
  use super::*;

  fn prod() -> Suite {
    Suite::new("soroi.dev")
  }

  #[test]
  fn reads_the_app_list_from_the_suite_package() {
    let ids: Vec<_> = prod().apps().iter().map(|a| a.id).collect();
    assert!(ids.contains(&"issues"));
    assert!(ids.contains(&"account"));
    assert!(!ids.contains(&"support"), "support is not live yet");
    assert!(Suite::new("soroi.localhost").apps().iter().any(|a| a.id == "support"));
  }

  #[test]
  fn builds_app_urls() {
    let notes = prod().app("notes").unwrap();
    assert_eq!(prod().app_url(notes, "/p/1").as_str(), "https://notes.soroi.dev/p/1");
    let local = Suite::new("soroi.localhost");
    assert_eq!(local.home().as_str(), "http://issues.soroi.localhost:3017/");
  }

  #[test]
  fn keeps_suite_and_sign_in_pages_in_the_window() {
    let s = prod();
    let ok = |u: &str| s.stays_in_window(&Url::parse(u).unwrap());
    assert!(ok("https://account.soroi.dev/login"));
    assert!(ok("https://soroi.dev/"));
    assert!(ok("https://accounts.google.com/o/oauth2/v2/auth?x=1"));
    assert!(ok("https://github.com/login/oauth/authorize"));
    assert!(!ok("https://github.com/soroistack/soroi"));
    assert!(!ok("http://issues.soroi.dev/"));
    assert!(!ok("https://evilsoroi.dev/"));
  }

  #[test]
  fn maps_deep_links() {
    let s = prod();
    let link = |l: &str| s.deep_link(l).map(|u| u.to_string());
    assert_eq!(link("soroi://issues/KAA-12").as_deref(), Some("https://issues.soroi.dev/issue/KAA-12"));
    assert_eq!(link("soroi://notes/p/abc?x=1").as_deref(), Some("https://notes.soroi.dev/p/abc?x=1"));
    assert_eq!(link("soroi://git").as_deref(), Some("https://git.soroi.dev/"));
    assert_eq!(link("https://errors.soroi.dev/i/9").as_deref(), Some("https://errors.soroi.dev/i/9"));
    assert_eq!(link("soroi://nope/x"), None);
    assert_eq!(link("https://example.com"), None);
    assert_eq!(link("--flag"), None);
  }
}
