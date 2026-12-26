//! Menú de la barra de macOS en el idioma de la app. Es el que Tauri pone por defecto (mismas entradas y atajos),
//! con los textos traducidos. En Windows y Linux la app no tiene menú nativo.

use tauri::menu::{AboutMetadata, Menu, PredefinedMenuItem as Item, Submenu, HELP_SUBMENU_ID, WINDOW_SUBMENU_ID};
use tauri::{AppHandle, Wry};

use crate::modules::shared::i18n::tr;

/// Crea el menú y sustituye al actual (al arrancar y al cambiar de idioma).
pub fn apply(app: &AppHandle) -> tauri::Result<()> {
    app.set_menu(build(app)?)?;
    Ok(())
}

fn build(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let info = app.package_info();
    let name = info.name.clone();
    let bundle = &app.config().bundle;
    let about = AboutMetadata {
        name: Some(name.clone()),
        version: Some(info.version.to_string()),
        copyright: bundle.copyright.clone(),
        authors: bundle.publisher.clone().map(|p| vec![p]),
        ..Default::default()
    };
    let line = || Item::separator(app);
    let close = || Item::close_window(app, Some(&tr!("menu.closeWindow")));
    Menu::with_items(
        app,
        &[
            &Submenu::with_items(
                app,
                &name,
                true,
                &[
                    &Item::about(app, Some(&tr!("menu.about", app = name)), Some(about))?,
                    &line()?,
                    &Item::services(app, Some(&tr!("menu.services")))?,
                    &line()?,
                    &Item::hide(app, Some(&tr!("menu.hide", app = name)))?,
                    &Item::hide_others(app, Some(&tr!("menu.hideOthers")))?,
                    &line()?,
                    &Item::quit(app, Some(&tr!("menu.quit", app = name)))?,
                ],
            )?,
            &Submenu::with_items(app, tr!("menu.file"), true, &[&close()?])?,
            &Submenu::with_items(
                app,
                tr!("menu.edit"),
                true,
                &[
                    &Item::undo(app, Some(&tr!("menu.undo")))?,
                    &Item::redo(app, Some(&tr!("menu.redo")))?,
                    &line()?,
                    &Item::cut(app, Some(&tr!("menu.cut")))?,
                    &Item::copy(app, Some(&tr!("menu.copy")))?,
                    &Item::paste(app, Some(&tr!("menu.paste")))?,
                    &Item::select_all(app, Some(&tr!("menu.selectAll")))?,
                ],
            )?,
            &Submenu::with_items(app, tr!("menu.view"), true, &[&Item::fullscreen(app, Some(&tr!("menu.fullScreen")))?])?,
            &Submenu::with_id_and_items(
                app,
                WINDOW_SUBMENU_ID,
                tr!("menu.window"),
                true,
                &[
                    &Item::minimize(app, Some(&tr!("menu.minimize")))?,
                    &Item::maximize(app, Some(&tr!("menu.zoom")))?,
                    &line()?,
                    &close()?,
                ],
            )?,
            &Submenu::with_id_and_items(app, HELP_SUBMENU_ID, tr!("menu.help"), true, &[])?,
        ],
    )
}
