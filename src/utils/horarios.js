import { pool } from '../config/db.js'

export const HORARIOS_ESTUDIO = ['08:30', '11:00', '14:00', '16:30', '18:30', '20:00']

const FECHA_REGEX = /^\d{4}-\d{2}-\d{2}$/
const HORA_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/
const MES_REGEX = /^\d{4}-\d{2}$/
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Valida que la fecha tenga formato YYYY-MM-DD y sea una fecha real del calendario. */
export function esFechaValida(fecha) {
  if (typeof fecha !== 'string' || !FECHA_REGEX.test(fecha)) return false
  const [y, m, d] = fecha.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() + 1 === m &&
    dt.getUTCDate() === d
  )
}

/** Valida formato 24h HH:mm (ej. "08:30", "14:00"). */
export function esHoraValida(hora) {
  return typeof hora === 'string' && HORA_REGEX.test(hora)
}

/** Valida formato YYYY-MM y devuelve los límites [inicio, fin) para consultas SQL. */
export function parsearRangoMes(mes) {
  if (typeof mes !== 'string' || !MES_REGEX.test(mes)) return null
  const [y, m] = mes.split('-').map(Number)
  if (!y || !m || m < 1 || m > 12) return null
  const inicio = `${y}-${String(m).padStart(2, '0')}-01`
  const fin = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10)
  return { inicio, fin }
}

export function esUuidValido(id) {
  return typeof id === 'string' && UUID_REGEX.test(id)
}

/**
 * Verifica si una fecha o combinación (fecha, horario) está bloqueada.
 * Retorna el registro de bloqueo coincidente o null si está disponible.
 */
export async function verificarBloqueo(fecha, horario = null) {
  const result = await pool.query(
    `SELECT id, TO_CHAR(fecha, 'YYYY-MM-DD') AS fecha, hora, motivo
     FROM bloqueos
     WHERE fecha = $1 AND (hora IS NULL OR ($2::varchar IS NOT NULL AND hora = $2))
     ORDER BY hora NULLS FIRST
     LIMIT 1`,
    [fecha, horario]
  )
  return result.rows[0] || null
}
