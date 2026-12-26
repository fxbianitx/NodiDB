//! Agentes de IA: herramientas que NodiDB ofrece por MCP (y enlaces `nodidb://`) para que un agente consulte las
//! bases del usuario y le abra tablas o consultas en la app.
//!
//! - Nunca escriben: las consultas van en una transacción de solo lectura (`DbSession::stream`).
//! - Nunca ven secretos: usan las conexiones guardadas y el llavero, como la app.
//! - En producción y preproducción se rechazan las consultas que el plan estima pesadas.
//! - Abrir algo en la interfaz solo abre (pestaña de tabla con filtros o editor con SQL): no ejecuta SQL libre.

pub mod dtos;
pub mod links;
pub mod ports;
pub mod settings;
pub mod tools;

#[cfg(test)]
mod tests;
