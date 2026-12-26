//! Servidor MCP (Model Context Protocol) de NodiDB para agentes de IA.
//!
//! - `protocol`: JSON-RPC de MCP (initialize, tools/list, tools/call…), sin transporte.
//! - `http`: transporte «Streamable HTTP» en 127.0.0.1 con clave (`Authorization: Bearer`). Responde JSON, sin SSE.
//! - `bridge`: `nodidb mcp`, puente stdio → HTTP para clientes que solo lanzan procesos (Claude Desktop…).
//! - `wsl`: Claude Code dentro de WSL (Windows), por el puente.

pub mod bridge;
pub mod clients;
mod config_file;
pub mod http;
pub mod protocol;
pub mod wsl;

#[cfg(test)]
mod tests;
