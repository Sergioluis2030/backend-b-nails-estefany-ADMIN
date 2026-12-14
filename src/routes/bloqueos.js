import express from 'express'
import { pool } from '../config/db.js'
import { authMiddleware } from '../middleware/auth.js'
import { sanitizeInput } from '../middleware/sanitize.js'
import { broadcast } from '../config/ws.js'
import {
  esFechaValida,
  esHoraValida,
  esUuidValido,
  parsearRangoMes
} from '../utils/horarios.js'

const router = express.Router()

function formatBloqueo(row) {
  return {
    id: row.id,
    fecha: row.fecha,
    hora: row.hora || null,
    dia_completo: row.hora === null,
    motivo: row.motivo || null
  }
}

async function buscarCitasAfectadas(db, fecha, horas = null) {
  const params = [fecha]
  let filtroHora = ''
  if (Array.isArray(horas) && horas.length > 0) {
    params.push(horas)
    filtroHora = 'AND horario = ANY($2::varchar[])'
  }
  const res = await db.query(
    `SELECT id, nombre, telefono, servicio, TO_CHAR(fecha, 'YYYY-MM-DD') AS fecha, horario, estado
     FROM reservas
     WHERE fecha = $1 AND estado IN ('pendiente', 'completada') ${filtroHora}
     ORDER BY horario ASC`,
    params
  )
  return res.rows
}

// PUBLICO - Listar bloqueos (?mes=YYYY-MM y/o ?fecha=YYYY-MM-DD)
router.get('/', sanitizeInput, async (req, res) => {
  const { mes, fecha } = req.query
  const conditions = []
  const params = []

  if (fecha) {
    if (!esFechaValida(fecha)) {
      return res.status(400).json({ error: 'fecha inválida, formato YYYY-MM-DD' })
    }
    params.push(fecha)
    conditions.push(`fecha = $${params.length}`)
  } else if (mes) {
    const rango = parsearRangoMes(mes)
    if (!rango) {
      return res.status(400).json({ error: 'mes inválido, formato YYYY-MM' })
    }
    params.push(rango.inicio, rango.fin)
    conditions.push(`fecha >= $${params.length - 1} AND fecha < $${params.length}`)
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

  try {
    const result = await pool.query(
      `SELECT id, TO_CHAR(fecha, 'YYYY-MM-DD') AS fecha, hora, motivo
       FROM bloqueos
       ${where}
       ORDER BY fecha ASC, hora ASC NULLS FIRST`,
      params
    )
    res.json(result.rows.map(formatBloqueo))
  } catch (e) {
    console.error(e)
    res.status(500).json({ error: 'Error consultando bloqueos' })
  }
})

// ADMIN - Bloquear día completo o uno/varios horarios
router.post('/', authMiddleware, sanitizeInput, async (req, res) => {
  const { fecha, dia_completo, hora, horas, motivo } = req.body

  if (!esFechaValida(fecha)) {
    return res.status(400).json({ error: 'Fecha inválida, formato requerido YYYY-MM-DD' })
  }

  const motivoLimpio =
    typeof motivo === 'string' && motivo.trim() ? motivo.trim().slice(0, 255) : null

  const esDiaCompleto = dia_completo === true || dia_completo === 'true'

  if (esDiaCompleto) {
    const client = await pool.connect()
    try {
      await client.query('BEGIN')

      const yaDia = await client.query(
        'SELECT id FROM bloqueos WHERE fecha = $1 AND hora IS NULL',
        [fecha]
      )
      if (yaDia.rows.length > 0) {
        await client.query('ROLLBACK')
        return res.status(409).json({ error: 'La fecha ya tiene un bloqueo de día completo' })
      }

      // Al bloquear el día completo se limpian bloqueos parciales previos de esa fecha
      await client.query('DELETE FROM bloqueos WHERE fecha = $1 AND hora IS NOT NULL', [fecha])

      const insert = await client.query(
        `INSERT INTO bloqueos (fecha, hora, motivo)
         VALUES ($1, NULL, $2)
         RETURNING id, TO_CHAR(fecha, 'YYYY-MM-DD') AS fecha, hora, motivo`,
        [fecha, motivoLimpio]
      )

      const citasAfectadas = await buscarCitasAfectadas(client, fecha)
      await client.query('COMMIT')

      const bloqueo = formatBloqueo(insert.rows[0])
      broadcast({ type: 'bloqueo_actualizado', fecha })

      const payload = {
        message: 'Día bloqueado correctamente',
        bloqueo,
        bloqueos: [bloqueo],
        citasAfectadas
      }
      if (citasAfectadas.length > 0) {
        payload.advertencia = `Existen ${citasAfectadas.length} cita(s) activa(s) en esta fecha`
      }
      return res.status(201).json(payload)
    } catch (e) {
      await client.query('ROLLBACK')
      if (e.code === '23505') {
        return res.status(409).json({ error: 'La fecha ya tiene un bloqueo de día completo' })
      }
      console.error(e)
      return res.status(500).json({ error: 'Error creando bloqueo' })
    } finally {
      client.release()
    }
  }

  // Bloqueo de uno o varios horarios específicos
  const listaHoras = []
  if (Array.isArray(horas)) listaHoras.push(...horas)
  if (typeof hora === 'string' && hora.trim() !== '') listaHoras.push(hora.trim())

  const horasUnicas = [...new Set(listaHoras.map(h => (typeof h === 'string' ? h.trim() : h)))]
  if (horasUnicas.length === 0) {
    return res.status(400).json({
      error: 'Debes indicar dia_completo: true o al menos un horario en formato HH:mm'
    })
  }

  const invalidas = horasUnicas.filter(h => !esHoraValida(h))
  if (invalidas.length > 0) {
    return res.status(400).json({
      error: `Horario inválido (${invalidas.join(', ')}), formato esperado HH:mm`
    })
  }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const yaDia = await client.query(
      'SELECT id FROM bloqueos WHERE fecha = $1 AND hora IS NULL',
      [fecha]
    )
    if (yaDia.rows.length > 0) {
      await client.query('ROLLBACK')
      return res.status(409).json({ error: 'La fecha ya está bloqueada por día completo' })
    }

    const existentesRes = await client.query(
      'SELECT hora FROM bloqueos WHERE fecha = $1 AND hora = ANY($2::varchar[])',
      [fecha, horasUnicas]
    )
    const existentesSet = new Set(existentesRes.rows.map(r => r.hora))
    const horasNuevas = horasUnicas.filter(h => !existentesSet.has(h))
    const omitidos = horasUnicas.filter(h => existentesSet.has(h))

    if (horasNuevas.length === 0) {
      await client.query('ROLLBACK')
      return res.status(409).json({
        error:
          horasUnicas.length === 1
            ? 'El horario seleccionado ya está bloqueado'
            : 'Todos los horarios seleccionados ya están bloqueados'
      })
    }

    const insert = await client.query(
      `INSERT INTO bloqueos (fecha, hora, motivo)
       SELECT $1, h, $3
       FROM UNNEST($2::varchar[]) AS h
       RETURNING id, TO_CHAR(fecha, 'YYYY-MM-DD') AS fecha, hora, motivo`,
      [fecha, horasNuevas, motivoLimpio]
    )

    const citasAfectadas = await buscarCitasAfectadas(client, fecha, horasNuevas)
    await client.query('COMMIT')

    const bloqueos = insert.rows.map(formatBloqueo)
    broadcast({ type: 'bloqueo_actualizado', fecha })

    const payload = {
      message: bloqueos.length === 1 ? 'Horario bloqueado correctamente' : 'Horarios bloqueados correctamente',
      bloqueos,
      citasAfectadas
    }
    if (bloqueos.length === 1) payload.bloqueo = bloqueos[0]
    if (omitidos.length > 0) payload.omitidos = omitidos
    if (citasAfectadas.length > 0) {
      payload.advertencia = `Existen ${citasAfectadas.length} cita(s) activa(s) en el horario bloqueado`
    }
    return res.status(201).json(payload)
  } catch (e) {
    await client.query('ROLLBACK')
    if (e.code === '23505') {
      return res.status(409).json({ error: 'Uno o más horarios ya estaban bloqueados' })
    }
    console.error(e)
    return res.status(500).json({ error: 'Error creando bloqueo' })
  } finally {
    client.release()
  }
})

// ADMIN - Eliminar bloqueo por fecha (y opcionalmente &hora=HH:mm)
router.delete('/', authMiddleware, sanitizeInput, async (req, res) => {
  const { fecha, hora } = req.query

  if (!esFechaValida(fecha)) {
    return res.status(400).json({ error: 'fecha inválida, formato requerido YYYY-MM-DD' })
  }

  let query
  let params
  if (hora !== undefined && hora !== '') {
    if (!esHoraValida(hora)) {
      return res.status(400).json({ error: 'hora inválida, formato requerido HH:mm' })
    }
    query = `DELETE FROM bloqueos
             WHERE fecha = $1 AND hora = $2
             RETURNING id, TO_CHAR(fecha, 'YYYY-MM-DD') AS fecha, hora, motivo`
    params = [fecha, hora]
  } else {
    query = `DELETE FROM bloqueos
             WHERE fecha = $1
             RETURNING id, TO_CHAR(fecha, 'YYYY-MM-DD') AS fecha, hora, motivo`
    params = [fecha]
  }

  try {
    const result = await pool.query(query, params)
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Bloqueo no encontrado' })
    }

    broadcast({ type: 'bloqueo_actualizado', fecha })
    return res.json({
      message: 'Bloqueo eliminado',
      eliminados: result.rows.map(formatBloqueo)
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ error: 'Error eliminando bloqueo' })
  }
})

// ADMIN - Eliminar bloqueo por ID
router.delete('/:id', authMiddleware, async (req, res) => {
  if (!esUuidValido(req.params.id)) {
    return res.status(400).json({ error: 'ID de bloqueo inválido' })
  }

  try {
    const result = await pool.query(
      `DELETE FROM bloqueos
       WHERE id = $1
       RETURNING id, TO_CHAR(fecha, 'YYYY-MM-DD') AS fecha, hora, motivo`,
      [req.params.id]
    )
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Bloqueo no encontrado' })
    }

    const bloqueo = formatBloqueo(result.rows[0])
    broadcast({ type: 'bloqueo_actualizado', fecha: bloqueo.fecha })
    return res.json({ message: 'Bloqueo eliminado', bloqueo })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ error: 'Error eliminando bloqueo' })
  }
})

export default router
