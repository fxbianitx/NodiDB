# Bastión SSH de prueba

Servidor SSH (puerto 2222 en el Mac) para probar el túnel. Desde él se llega a `postgres:5432` y `mysql:3306`
por la red interna de Docker, que no se ven desde fuera con esos nombres.

- Usuario `dev`, contraseña `dev123`.
- `id_ed25519`: clave sin frase. `id_ed25519_cifrada`: frase `frase123`.

Son claves **solo de pruebas**: no las uses para nada más.

```bash
docker compose -f docker/compose.yaml up -d --build ssh
cd backend && cargo test -- --ignored ssh
```
