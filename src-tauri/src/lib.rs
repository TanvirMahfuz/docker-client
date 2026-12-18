mod docker;

use tauri::Manager;
use tauri::webview::PageLoadEvent;

use docker::{DockerState, EventWatch, ShellSessions, containers, events, images, networks, run, shell, stats, system, volumes};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(DockerState::default())
        .manage(ShellSessions::default())
        .manage(EventWatch::default())
        // The window starts hidden (tauri.conf.json): the frontend shows it
        // once it has drawn its first frame, so it never appears empty. In
        // case that never happens (a script error), show it here a moment
        // after the page has loaded.
        .on_page_load(|webview, payload| {
            if payload.event() == PageLoadEvent::Finished {
                let window = webview.window();
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_secs(2));
                    let _ = window.show();
                });
            }
        })
        .invoke_handler(tauri::generate_handler![
            system::engine_info,
            containers::list_containers,
            containers::start_container,
            containers::stop_container,
            containers::restart_container,
            containers::remove_container,
            containers::container_top,
            containers::inspect_container,
            containers::container_sizes,
            images::list_images,
            images::remove_image,
            images::inspect_image,
            volumes::list_volumes,
            volumes::volume_sizes,
            volumes::inspect_volume,
            volumes::remove_volume,
            networks::list_network_details,
            networks::inspect_network,
            networks::remove_network,
            run::image_defaults,
            run::list_networks,
            run::run_container,
            shell::shell_open,
            shell::shell_write,
            shell::shell_resize,
            shell::shell_close,
            shell::shell_close_all,
            stats::usage_snapshot,
            stats::disk_usage,
            events::watch_events,
            events::unwatch_events,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            // Quitting: end the shells we started, so they don't linger in the containers.
            if let tauri::RunEvent::Exit = event {
                let docker = app.state::<DockerState>();
                let sessions = app.state::<ShellSessions>();
                tauri::async_runtime::block_on(shell::close_all(&docker, &sessions));
            }
        });
}
