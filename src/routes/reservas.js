
import express from 'express'
import { pool } from '../config/db.js'
import { authMiddleware } from '../middleware/auth.js'
import { sanitizeInput, validateReserva } from '../middleware/sanitize.js'
import { upload } from '../middleware/upload.js'
import { broadcast } from '../config/ws.js'
import { enviarEmail } from '../config/mailer.js'
import { buildReservaEmail } from '../templates/reservaEmail.js'
import { enviarReservaNuevaWhatsApp } from '../utils/send-wathsapp.js'
import {
  HORARIOS_ESTUDIO,
  esFechaValida,
  esHoraValida,
  verificarBloqueo
} from '../utils/horarios.js'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const router = express.Router()
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

function borrarArchivoSubido(file) {
  if (!file) return
  try { fs.unlinkSync(path.join(file.destination, file.filename)) } catch {}
}

// PUBLICO - Crear reserva con foto
router.post('/', upload.single('fotoPago'), sanitizeInput, validateReserva, async (req,res)=>{
  if(!req.file) return res.status(400).json({ error: 'Foto de comprobante requerida' })

  const { nombre, telefono, servicio, correo, fecha, horario, notas } = req.body
  const fechaNormalizada = String(fecha).slice(0, 10)
  const hoy = new Date()
  const anioCarpeta = hoy.getFullYear()
  const mesCarpeta = String(hoy.getMonth()+1).padStart(2,'0')
  const fotoPath = `/uploads/pagos/${anioCarpeta}/${mesCarpeta}/${req.file.filename}`

  try{
    const bloqueo = await verificarBloqueo(fechaNormalizada, horario)
    if(bloqueo){
      borrarArchivoSubido(req.file)
      return res.status(409).json({ error: 'La fecha o el horario seleccionado no está disponible' })
    }

    // QUERY PREPARADA - $1,$2... evita SQL injection totalmente
    const query = `
      INSERT INTO reservas (nombre, telefono, servicio, correo, fecha, horario, notas, foto_pago_path, estado)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'pendiente')
      RETURNING id, nombre, telefono, servicio, correo, fecha, horario, notas, foto_pago_path, estado, created_at
    `
    const result = await pool.query(query, [nombre, telefono, servicio, correo, fechaNormalizada, horario, notas || null, fotoPath])
    const reserva = result.rows[0]
    // Construir URL completa para frontend
    reserva.fotoPagoUrl = `${req.protocol}://${req.get('host')}${reserva.foto_pago_path}`
    reserva.fotoPago = reserva.foto_pago_path
    // Notificación WhatsApp en proceso aparte (no bloquea la respuesta)
    enviarReservaNuevaWhatsApp(reserva)
    res.status(201).json({ message: 'Reserva creada', reserva })
  }catch(e){
    // Si falla, borrar foto subida
    borrarArchivoSubido(req.file)
    console.error(e)
    res.status(500).json({ error: 'Error guardando reserva' })
  }
})

// PUBLICO - Horarios ocupados y bloqueados por fecha
router.get('/horarios/:fecha', sanitizeInput, async (req,res)=>{
  const { fecha } = req.params
  if(!esFechaValida(fecha)){
    return res.status(400).json({ error: 'fecha inválida, formato YYYY-MM-DD' })
  }
  try{
    const [reservasRes, bloqueosRes] = await Promise.all([
      pool.query(`
        SELECT horario FROM reservas
        WHERE fecha = $1 AND estado IN ('pendiente','completada')
      `, [fecha]),
      pool.query(`
        SELECT hora, motivo FROM bloqueos
        WHERE fecha = $1
      `, [fecha])
    ])

    const bloqueoDia = bloqueosRes.rows.find(b => b.hora === null)
    if(bloqueoDia){
      return res.json({
        fecha,
        bloqueado: true,
        motivo: bloqueoDia.motivo || null,
        ocupados: [...HORARIOS_ESTUDIO],
        horasBloqueadas: [...HORARIOS_ESTUDIO]
      })
    }

    const horasReservadas = reservasRes.rows.map(r => r.horario)
    const horasBloqueadas = bloqueosRes.rows.map(b => b.hora).filter(Boolean)
    const ocupados = [...new Set([...horasReservadas, ...horasBloqueadas])]

    res.json({ fecha, bloqueado: false, ocupados, horasBloqueadas })
  }catch(e){
    console.error(e)
    res.status(500).json({ error: 'Error consultando horarios' })
  }
})

// ADMIN - Citas completadas para calendario (?mes=YYYY-MM opcional)
router.get('/calendario', authMiddleware, sanitizeInput, async (req,res)=>{
  const { mes } = req.query
  let where = "WHERE estado = 'completada'"
  const params = []
  if(mes){
    const [y, m] = mes.split('-').map(Number)
    if(!y || !m || m<1 || m>12) return res.status(400).json({ error: 'mes inválido, formato YYYY-MM' })
    const inicio = `${y}-${String(m).padStart(2,'0')}-01`
    const fin = new Date(Date.UTC(y, m, 1)).toISOString().slice(0,10)
    params.push(inicio, fin)
    where += " AND fecha >= $1 AND fecha < $2"
  }
  try{
    const result = await pool.query(`
      SELECT id, fecha, horario, servicio,foto_pago_path, nombre, correo, telefono, estado, notas
      FROM reservas
      ${where}
      ORDER BY fecha ASC, horario ASC
    `, params)
    const citas = result.rows.map(r=>({
      id: r.id,
      title: `${r.servicio} - ${r.nombre}`,
      start: r.horario ? `${r.fecha}T${r.horario}` : r.fecha,
      fecha: r.fecha,
      horario: r.horario,
      foto_pago_path: r.foto_pago_path,
      servicio: r.servicio,
      correo:  r.correo,
      telefono: r.telefono,
      nombre: r.nombre,
      notas: r.notas,
      estado: r.estado
    }))
    res.json(citas)
  }catch(e){
    console.error(e)
    res.status(500).json({ error: 'Error consultando citas' })
  }
})

// ADMIN - Listar (pendientes desde el mes actual hacia adelante)
router.get('/', authMiddleware, async (req,res)=>{
  const result = await pool.query(`
    SELECT id, nombre, telefono, servicio, correo, fecha, horario, notas, foto_pago_path as "fotoPago", estado, created_at
    FROM reservas
    WHERE estado = 'pendiente'
      AND fecha >= date_trunc('month', CURRENT_DATE)
    ORDER BY created_at DESC
  `)
  const reservas = result.rows.map(r=> ({
    ...r,
    fotoPagoUrl: `${req.protocol}://${req.get('host')}${r.fotoPago}`,
    fotoPago: `${req.protocol}://${req.get('host')}${r.fotoPago}`
  }))
  res.json(reservas)
})

// ADMIN - Cambiar estado (y opcionalmente fecha / horario)
router.patch('/:id', authMiddleware, sanitizeInput, async (req,res)=>{
  const { estado, fecha, horario } = req.body
  if(estado === undefined) return res.status(400).json({ error: 'Campo estado requerido' })
  if(!['pendiente','completada','cancelada'].includes(estado)) return res.status(400).json({ error: 'Estado inválido' })

  const updates = { estado }
  if(fecha !== undefined){
    if(!esFechaValida(fecha)) return res.status(400).json({ error: 'Fecha inválida' })
    updates.fecha = fecha
  }
  if(horario !== undefined){
    if(!esHoraValida(horario)) return res.status(400).json({ error: 'Horario inválido' })
    updates.horario = horario
  }

  if(estado !== 'cancelada' && (fecha !== undefined || horario !== undefined)){
    const actual = await pool.query(
      `SELECT TO_CHAR(fecha, 'YYYY-MM-DD') AS fecha, horario FROM reservas WHERE id = $1`,
      [req.params.id]
    )
    if(actual.rows.length === 0) return res.status(404).json({ error: 'Reserva no encontrada' })

    const fechaFinal = updates.fecha ?? actual.rows[0].fecha
    const horarioFinal = updates.horario ?? actual.rows[0].horario
    const bloqueo = await verificarBloqueo(fechaFinal, horarioFinal)
    if(bloqueo){
      return res.status(409).json({ error: 'La fecha o el horario seleccionado no está disponible' })
    }
  }

  const keys = Object.keys(updates)
  const setClause = keys.map((k,i)=> `${k} = $${i+1}`).join(', ')
  const result = await pool.query(`
    UPDATE reservas SET ${setClause} WHERE id = $${keys.length + 1} RETURNING *
  `, [...Object.values(updates), req.params.id])

  if(result.rows.length===0) return res.status(404).json({ error: 'Reserva no encontrada' })
  const reserva = result.rows[0]

  broadcast({ type: 'reserva_actualizada', reserva })

  if(estado === 'completada'){
    try{
      const cliente = await pool.query(`
        SELECT id, visitas FROM clientes
        WHERE LOWER(nombre) = LOWER($1)
          AND LOWER(telefono) = LOWER($2)
          AND LOWER(correo) = LOWER($3)
      `, [reserva.nombre, reserva.telefono, reserva.correo])
      if(cliente.rows.length > 0){
        const c = cliente.rows[0]
        const upd = await pool.query('UPDATE clientes SET visitas = visitas + 1 WHERE id = $1 RETURNING *', [c.id])
        console.log(`📊 Visita +${upd.rows[0].visitas} para cliente ${c.id}`)
        broadcast({ type: 'cliente_actualizado', cliente: upd.rows[0] })
      }
    }catch(e){
      console.error('❌ Error sumando visita:', e.message)
    }
  }

  if(['completada','cancelada'].includes(estado) && reserva.correo){
    try{
      const { html, text, asunto } = buildReservaEmail(reserva, estado)
      enviarEmail({ to: reserva.correo, subject: asunto, text, html })
        .then(()=> console.log(`📧 Correo enviado a ${reserva.correo} (${estado})`))
        .catch(e=> console.error('❌ Error enviando correo:', e.message))
    }catch(e){
      console.error('❌ Error enviando correo:', e.message)
    }
  }

  res.json({ message: 'Actualizada', reserva })
})

router.delete('/:id', authMiddleware, async (req,res)=>{
  const find = await pool.query('SELECT foto_pago_path, correo, nombre, telefono, servicio, fecha, horario, notas FROM reservas WHERE id = $1', [req.params.id])
  if(find.rows.length===0) return res.status(404).json({ error: 'No encontrada' })
  const reserva = find.rows[0]

  await pool.query('DELETE FROM reservas WHERE id = $1', [req.params.id])

  try{
    const filePath = path.join(__dirname, '../../uploads', reserva.foto_pago_path.replace(/^\/uploads\//, ''))
    if(fs.existsSync(filePath)) fs.unlinkSync(filePath)
  }catch{}

  try{
    const cliente = await pool.query(`
      SELECT id, visitas FROM clientes
      WHERE LOWER(nombre) = LOWER($1)
        AND LOWER(telefono) = LOWER($2)
        AND LOWER(correo) = LOWER($3)
    `, [reserva.nombre, reserva.telefono, reserva.correo])
    if(cliente.rows.length > 0){
      const c = cliente.rows[0]
      const upd = await pool.query('UPDATE clientes SET visitas = GREATEST(visitas - 1, 0) WHERE id = $1 RETURNING *', [c.id])
      console.log(`📊 Visita -1 para cliente ${c.id}`)
      broadcast({ type: 'cliente_actualizado', cliente: upd.rows[0] })
    }
  }catch(e){
    console.error('❌ Error restando visita:', e.message)
  }

  if(reserva.correo){
    try{
      const { html, text, asunto } = buildReservaEmail(reserva, 'cancelada')
      enviarEmail({ to: reserva.correo, subject: asunto, text, html })
        .then(()=> console.log(`📧 Correo de cancelación enviado a ${reserva.correo}`))
        .catch(e=> console.error('❌ Error enviando correo de cancelación:', e.message))
    }catch(e){
      console.error('❌ Error enviando correo de cancelación:', e.message)
    }
  }

  res.json({ message: 'Eliminada' })
})

export default router
