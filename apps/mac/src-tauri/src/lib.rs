mod menu;
mod suite;
mod window;

use std::sync::Mutex;

use tauri::{Manager, RunEvent, WindowEvent};
use tauri_plugin_deep_link::DeepLinkExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tauri_plugin_window_state::StateFlags;

use crate::{suite::Suite, window::Zoom};

pub fn run() {
  let app = tauri::Builder::default()
    // A second launch (a link on Linux and Windows, or the app icon) goes to the running app.
    .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
      let suite = app.state::<Suite>();
      match argv.iter().skip(1).find_map(|arg| suite.deep_link(arg)) {
        Some(url) => window::navigate(app, url),
        None => window::show(app),
      }
    }))
    .plugin(tauri_plugin_deep_link::init())
    .plugin(tauri_plugin_opener::init())
    .plugin(
      tauri_plugin_window_state::Builder::default()
        .with_state_flags(StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED | StateFlags::FULLSCREEN)
        .build(),
    )
    .plugin(
      tauri_plugin_global_shortcut::Builder::new()
        .with_handler(|app, _shortcut, event| {
          if event.state() == ShortcutState::Pressed {
            window::navigate(app, app.state::<Suite>().new_issue_url());
          }
        })
        .build(),
    )
    .manage(Suite::from_env())
    .manage(Zoom(Mutex::new(1.0)))
    .setup(|app| {
      let handle = app.handle();
      let mut links: Vec<String> = std::env::args().skip(1).collect();
      if let Ok(Some(urls)) = app.deep_link().get_current() {
        links.extend(urls.into_iter().map(String::from));
      }
      window::create(handle, window::start_url(handle, &links))?;
      menu::install(handle)?;

      let opener = handle.clone();
      app.deep_link().on_open_url(move |event| {
        let suite = opener.state::<Suite>();
        if let Some(url) = event.urls().iter().find_map(|url| suite.deep_link(url.as_str())) {
          window::navigate(&opener, url);
        }
      });

      // Wayland has no global hotkeys, so this can fail there. The tray item still works.
      if let Err(error) = app.global_shortcut().register(menu::QUICK_ADD_SHORTCUT) {
        eprintln!("soroi: no global hotkey {}: {error}", menu::QUICK_ADD_SHORTCUT);
      }
      Ok(())
    })
    .on_menu_event(menu::handle)
    .on_window_event(|window, event| {
      // On the Mac, closing the window keeps the app in the dock and the menu bar, like Safari or Mail.
      if cfg!(target_os = "macos")
        && let WindowEvent::CloseRequested { api, .. } = event
      {
        api.prevent_close();
        let _ = window.hide();
      }
    })
    .build(tauri::generate_context!())
    .expect("start Soroi");

  app.run(|_app, _event: RunEvent| {
    #[cfg(target_os = "macos")]
    if let RunEvent::Reopen { .. } = _event {
      window::show(_app);
    }
  });
}
