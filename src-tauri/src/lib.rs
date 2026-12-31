#[cfg(not(any(target_os = "android", target_os = "ios")))]
mod desktop_printer;
#[cfg(not(any(target_os = "android", target_os = "ios")))]
mod desktop_updater;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    let builder = builder.invoke_handler(tauri::generate_handler![
        desktop_updater::get_desktop_platform,
        desktop_updater::open_external_url,
        desktop_updater::download_and_run_desktop_update,
        desktop_printer::list_desktop_printers,
        desktop_printer::print_raw_desktop,
    ]);

    builder
        .run(tauri::generate_context!())
        .expect("error while running MY POS tauri application");
}
