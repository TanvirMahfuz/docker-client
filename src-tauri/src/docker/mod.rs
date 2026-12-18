pub mod client;
pub mod containers;
pub mod df;
pub mod events;
pub mod images;
pub mod networks;
pub mod run;
pub mod shell;
pub mod stats;
pub mod system;
pub mod volumes;

pub use client::DockerState;
pub use events::EventWatch;
pub use shell::ShellSessions;

/// Commands return errors to the UI as plain strings.
pub(crate) fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
