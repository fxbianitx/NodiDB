use crate::modules::connections::dtos::Connection;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::ConnectionRepository;

pub struct ListConnections<'a> {
    pub repo: &'a dyn ConnectionRepository,
}

impl ListConnections<'_> {
    pub fn execute(&self) -> Result<Vec<Connection>, AppError> {
        self.repo.list()
    }
}
