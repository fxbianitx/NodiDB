//! Puertos: lo que la lógica necesita del exterior, sin saber cómo se implementa.

pub mod connection_repository;
pub mod credential_store;
pub mod db_driver;
pub mod diagram_repository;
pub mod history_repository;
pub mod saved_query_repository;

pub use connection_repository::ConnectionRepository;
pub use credential_store::CredentialStore;
pub use db_driver::{ConnectConfig, DbDriver, DbSession, DriverRegistry, RowSink, ServerInfo, SshSettings, SslSettings, STREAM_BATCH};
pub use history_repository::HistoryRepository;
pub use saved_query_repository::SavedQueryRepository;
pub use diagram_repository::DiagramRepository;
