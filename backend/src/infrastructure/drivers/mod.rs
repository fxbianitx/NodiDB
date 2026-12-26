//! Drivers de bases de datos: uno por motor, detrás del port `DbDriver`.
//! Añadir un motor = crear su carpeta y registrarlo en `Drivers::engine`. El túnel SSH lo añade
//! `tunneled::Tunneled` a todos por igual.

pub mod clickhouse;
pub mod cockroachdb;
pub mod duckdb;
pub mod firebird;
mod gate;
pub mod libsql;
mod liveness;
pub mod mssql;
pub mod mysql;
pub mod postgres;
pub mod sqlite;
pub mod tidb;
mod tunneled;
#[cfg(test)]
mod network_tests;
#[cfg(test)]
mod tx_tests;

use std::path::PathBuf;
use std::sync::Arc;

use crate::modules::shared::ports::{DbDriver, DriverRegistry};

pub struct Drivers {
    /// `known_hosts` propio de NodiDB, en la carpeta de datos de la app.
    pub known_hosts: PathBuf,
}

impl Drivers {
    fn engine(engine: &str) -> Option<Arc<dyn DbDriver>> {
        match engine {
            "postgres" => Some(Arc::new(postgres::PostgresDriver)),
            "sqlite" => Some(Arc::new(sqlite::SqliteDriver)),
            "duckdb" => Some(Arc::new(self::duckdb::DuckDbDriver)),
            "clickhouse" => Some(Arc::new(clickhouse::ClickHouseDriver)),
            "libsql" => Some(Arc::new(libsql::LibSqlDriver)),
            "firebird" => Some(Arc::new(firebird::FirebirdDriver)),
            // Mismo protocolo: un driver para la familia MySQL.
            "mysql" | "mariadb" => Some(Arc::new(mysql::MySqlDriver)),
            // Mismos drivers que PostgreSQL y MySQL, con su puerto por defecto.
            "cockroachdb" => Some(Arc::new(cockroachdb::CockroachDriver)),
            "tidb" => Some(Arc::new(tidb::TidbDriver)),
            "mssql" => Some(Arc::new(mssql::MssqlDriver)),
            _ => None,
        }
    }
}

impl DriverRegistry for Drivers {
    fn driver(&self, engine: &str) -> Option<Arc<dyn DbDriver>> {
        let inner = Self::engine(engine)?;
        Some(Arc::new(tunneled::Tunneled { inner, known_hosts: self.known_hosts.clone() }))
    }
}
