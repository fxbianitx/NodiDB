/**
 * Columnas de contraseña, por su nombre: `password`, `user_password`, `passwd`, `pwd`, `pass`, `contraseña`…
 * («pass» solo como palabra: `passenger` o `compass` no cuentan). No mira el contenido (hash o no).
 */
const SECRET = /password|passwd|contrase(ñ|n)a|(^|[_\s.-])(pass|pwd)($|[_\s.-])/i

export const isSecretColumn = (name: string) => SECRET.test(name)
