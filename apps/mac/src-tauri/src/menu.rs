use tauri::{
  AppHandle, Manager, Runtime,
  menu::{Menu, MenuEvent, MenuItem, PredefinedMenuItem},
  tray::TrayIconBuilder,
};

#[cfg(target_os = "macos")]
use tauri::menu::Submenu;

use crate::{suite::Suite, window};

const OPEN_APP: &str = "open:";
const SWITCHER: &str = "switcher";
const NEW_ISSUE: &str = "new-issue";
const SHOW: &str = "show";
const QUIT: &str = "quit";
const RELOAD: &str = "reload";
const BACK: &str = "back";
const FORWARD: &str = "forward";
const ZOOM_IN: &str = "zoom-in";
const ZOOM_OUT: &str = "zoom-out";
const ZOOM_RESET: &str = "zoom-reset";

/// The global hotkey that opens a new issue from anywhere.
pub const QUICK_ADD_SHORTCUT: &str = "CommandOrControl+Alt+Shift+I";

pub fn install<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
  // Linux and Windows put a menu bar inside the window. The web header already does that job there.
  #[cfg(target_os = "macos")]
  app.set_menu(app_menu(app)?)?;

  let tray_menu = Menu::with_items(app, &[])?;
  for item in app_items(app, false)? {
    tray_menu.append(&item)?;
  }
  tray_menu.append_items(&[
    &PredefinedMenuItem::separator(app)?,
    &MenuItem::with_id(app, NEW_ISSUE, "New issue", true, Some(QUICK_ADD_SHORTCUT))?,
    &MenuItem::with_id(app, SHOW, "Show Soroi", true, None::<&str>)?,
    &PredefinedMenuItem::separator(app)?,
    &MenuItem::with_id(app, QUIT, "Quit Soroi", true, None::<&str>)?,
  ])?;

  let mut tray = TrayIconBuilder::with_id("soroi").tooltip("Soroi").menu(&tray_menu);
  #[cfg(target_os = "macos")]
  {
    tray = tray
      .icon_templated(tauri::include_image!("icons/tray.png"))
      .show_menu_on_left_click(true);
  }
  #[cfg(not(target_os = "macos"))]
  {
    tray = tray.icon(app.default_window_icon().cloned().expect("app icon"));
  }
  tray.build(app)?;
  Ok(())
}

fn app_items<R: Runtime>(app: &AppHandle<R>, shortcuts: bool) -> tauri::Result<Vec<MenuItem<R>>> {
  let suite = app.state::<Suite>();
  suite
    .apps()
    .iter()
    .enumerate()
    .map(|(index, entry)| {
      let accelerator = (shortcuts && index < 9).then(|| format!("CmdOrCtrl+{}", index + 1));
      MenuItem::with_id(app, format!("{OPEN_APP}{}", entry.id), entry.name, true, accelerator)
    })
    .collect()
}

#[cfg(target_os = "macos")]
fn app_menu<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
  let soroi = Submenu::with_items(
    app,
    "Soroi",
    true,
    &[
      &PredefinedMenuItem::about(app, Some("About Soroi"), None)?,
      &PredefinedMenuItem::separator(app)?,
      &PredefinedMenuItem::services(app, None)?,
      &PredefinedMenuItem::separator(app)?,
      &PredefinedMenuItem::hide(app, None)?,
      &PredefinedMenuItem::hide_others(app, None)?,
      &PredefinedMenuItem::show_all(app, None)?,
      &PredefinedMenuItem::separator(app)?,
      &PredefinedMenuItem::quit(app, None)?,
    ],
  )?;
  let file = Submenu::with_items(
    app,
    "File",
    true,
    &[
      &MenuItem::with_id(app, NEW_ISSUE, "New Issue", true, Some(QUICK_ADD_SHORTCUT))?,
      &PredefinedMenuItem::separator(app)?,
      &PredefinedMenuItem::close_window(app, None)?,
    ],
  )?;
  let edit = Submenu::with_items(
    app,
    "Edit",
    true,
    &[
      &PredefinedMenuItem::undo(app, None)?,
      &PredefinedMenuItem::redo(app, None)?,
      &PredefinedMenuItem::separator(app)?,
      &PredefinedMenuItem::cut(app, None)?,
      &PredefinedMenuItem::copy(app, None)?,
      &PredefinedMenuItem::paste(app, None)?,
      &PredefinedMenuItem::select_all(app, None)?,
    ],
  )?;
  let view = Submenu::with_items(
    app,
    "View",
    true,
    &[
      &MenuItem::with_id(app, RELOAD, "Reload", true, Some("CmdOrCtrl+R"))?,
      &PredefinedMenuItem::separator(app)?,
      &MenuItem::with_id(app, ZOOM_RESET, "Actual Size", true, Some("CmdOrCtrl+0"))?,
      &MenuItem::with_id(app, ZOOM_IN, "Zoom In", true, Some("CmdOrCtrl+="))?,
      &MenuItem::with_id(app, ZOOM_OUT, "Zoom Out", true, Some("CmdOrCtrl+-"))?,
      &PredefinedMenuItem::separator(app)?,
      &PredefinedMenuItem::fullscreen(app, None)?,
    ],
  )?;
  let go = Submenu::with_items(
    app,
    "Go",
    true,
    &[
      &MenuItem::with_id(app, SWITCHER, "Switch App…", true, Some("CmdOrCtrl+K"))?,
      &MenuItem::with_id(app, BACK, "Back", true, Some("CmdOrCtrl+["))?,
      &MenuItem::with_id(app, FORWARD, "Forward", true, Some("CmdOrCtrl+]"))?,
      &PredefinedMenuItem::separator(app)?,
    ],
  )?;
  for item in app_items(app, true)? {
    go.append(&item)?;
  }
  let window = Submenu::with_items(
    app,
    "Window",
    true,
    &[
      &PredefinedMenuItem::minimize(app, None)?,
      &PredefinedMenuItem::maximize(app, None)?,
    ],
  )?;
  Menu::with_items(app, &[&soroi, &file, &edit, &view, &go, &window])
}

pub fn handle<R: Runtime>(app: &AppHandle<R>, event: MenuEvent) {
  let id = event.id().as_ref();
  if let Some(app_id) = id.strip_prefix(OPEN_APP) {
    let suite = app.state::<Suite>();
    if let Some(entry) = suite.app(app_id) {
      window::navigate(app, suite.app_url(entry, "/"));
    }
    return;
  }
  match id {
    // The web switcher listens for this event. See packages/ui/src/shell/open-switcher.ts.
    SWITCHER => window::eval(app, "window.dispatchEvent(new Event('soroi:open-switcher'))"),
    NEW_ISSUE => window::navigate(app, app.state::<Suite>().new_issue_url()),
    SHOW => window::show(app),
    QUIT => app.exit(0),
    RELOAD => window::eval(app, "location.reload()"),
    BACK => window::eval(app, "history.back()"),
    FORWARD => window::eval(app, "history.forward()"),
    ZOOM_IN => window::zoom(app, Some(0.1)),
    ZOOM_OUT => window::zoom(app, Some(-0.1)),
    ZOOM_RESET => window::zoom(app, None),
    _ => {}
  }
}
