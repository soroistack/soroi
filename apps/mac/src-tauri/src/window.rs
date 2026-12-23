use std::{fs, path::PathBuf, sync::Mutex};

use tauri::{
  AppHandle, Manager, Runtime, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
  webview::{NewWindowResponse, PageLoadEvent},
};
use url::Url;

use crate::suite::Suite;

pub const MAIN: &str = "main";

/// Google refuses sign-in in web views that do not look like a browser. WKWebView sends no Safari version.
#[cfg(target_os = "macos")]
const SAFARI_USER_AGENT: &str =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";

pub struct Zoom(pub Mutex<f64>);

pub fn create<R: Runtime>(app: &AppHandle<R>, start: Url) -> tauri::Result<WebviewWindow<R>> {
  let suite = app.state::<Suite>().inner().clone();
  let nav = (app.clone(), suite.clone());
  let popup = (app.clone(), suite.clone());
  let saver = app.clone();

  let builder = WebviewWindowBuilder::new(app, MAIN, WebviewUrl::External(start))
    .title("Soroi")
    .inner_size(1280.0, 820.0)
    .min_inner_size(720.0, 480.0)
    .initialization_script(page_script(&suite))
    .on_navigation(move |url| on_navigation(&nav.0, &nav.1, url))
    .on_new_window(move |url, _features| {
      if popup.1.stays_in_window(&url) {
        navigate(&popup.0, url);
      } else {
        open_in_browser(&url);
      }
      NewWindowResponse::Deny
    })
    // Without a handler, macOS cancels every download. The default place is the Downloads folder.
    .on_download(|_webview, _event| true)
    .on_document_title_changed(|window, title| {
      let _ = window.set_title(if title.is_empty() { "Soroi" } else { &title });
    })
    .on_page_load(move |_window, payload| {
      if payload.event() == PageLoadEvent::Finished {
        save_last_url(&saver, payload.url());
      }
    });

  #[cfg(target_os = "macos")]
  let builder = builder.user_agent(SAFARI_USER_AGENT);

  builder.build()
}

fn on_navigation<R: Runtime>(app: &AppHandle<R>, suite: &Suite, url: &Url) -> bool {
  match url.scheme() {
    "http" | "https" | "about" | "data" | "blob" | "tauri" => true,
    "soroi-open" => {
      if let Ok(target) = Url::parse(url.as_str().trim_start_matches("soroi-open:"))
        && matches!(target.scheme(), "http" | "https")
      {
        open_in_browser(&target);
      }
      false
    }
    "soroi" => {
      if let Some(target) = suite.deep_link(url.as_str()) {
        let app = app.clone();
        // Navigating inside the policy callback would re-enter WebKit, so it runs on the next main loop turn.
        let _ = app.clone().run_on_main_thread(move || navigate(&app, target));
      }
      false
    }
    _ => {
      open_in_browser(url);
      false
    }
  }
}

fn open_in_browser(url: &Url) {
  if let Err(error) = tauri_plugin_opener::open_url(url.as_str(), None::<&str>) {
    eprintln!("soroi: cannot open {url}: {error}");
  }
}

pub fn main_window<R: Runtime>(app: &AppHandle<R>) -> Option<WebviewWindow<R>> {
  app.get_webview_window(MAIN)
}

pub fn show<R: Runtime>(app: &AppHandle<R>) {
  if let Some(window) = main_window(app) {
    let _ = window.unminimize();
    let _ = window.show();
    let _ = window.set_focus();
  }
}

pub fn navigate<R: Runtime>(app: &AppHandle<R>, url: Url) {
  show(app);
  if let Some(window) = main_window(app) {
    let _ = window.navigate(url);
  }
}

pub fn eval<R: Runtime>(app: &AppHandle<R>, script: &str) {
  if let Some(window) = main_window(app) {
    let _ = window.eval(script);
  }
}

pub fn zoom<R: Runtime>(app: &AppHandle<R>, change: Option<f64>) {
  let state = app.state::<Zoom>();
  let mut level = state.0.lock().unwrap();
  *level = match change {
    Some(step) => (*level + step).clamp(0.5, 2.0),
    None => 1.0,
  };
  if let Some(window) = main_window(app) {
    let _ = window.set_zoom(*level);
  }
}

/// The first page: a link the app was opened with, else the last page, else the default app.
pub fn start_url<R: Runtime>(app: &AppHandle<R>, links: &[String]) -> Url {
  let suite = app.state::<Suite>();
  links
    .iter()
    .find_map(|link| suite.deep_link(link))
    .or_else(|| {
      let saved = fs::read_to_string(last_url_file(app)?).ok()?;
      Url::parse(saved.trim()).ok().filter(|url| suite.is_suite_url(url))
    })
    .unwrap_or_else(|| suite.home())
}

fn save_last_url<R: Runtime>(app: &AppHandle<R>, url: &Url) {
  if !app.state::<Suite>().is_suite_url(url) {
    return;
  }
  if let Some(file) = last_url_file(app) {
    let _ = fs::create_dir_all(file.parent().unwrap());
    let _ = fs::write(file, url.as_str());
  }
}

fn last_url_file<R: Runtime>(app: &AppHandle<R>) -> Option<PathBuf> {
  Some(app.path().app_config_dir().ok()?.join("last-url"))
}

fn page_script(suite: &Suite) -> String {
  let apps: Vec<String> = suite.apps().iter().map(|app| suite.app_url(app, "/").to_string()).collect();
  let config = serde_json::json!({
    "domain": suite.domain(),
    "protocol": if suite.is_local() { "http:" } else { "https:" },
    "mac": cfg!(target_os = "macos"),
    "apps": apps,
  });
  format!("window.__SOROI_APP__ = {config};\n{}", include_str!("inject.js"))
}
