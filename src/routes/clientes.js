
import express from 'express'
import { pool } from '../config/db.js'
import { authMiddleware } from '../middleware/auth.js'
import { sanitizeInput } from '../middleware/sanitize.js'
import { broadcast } from '../config/ws.js'

const router = express.Router()

const POR_PAGINA = 30

router.get('/', authMiddleware, sanitizeInput, async (req,res)=>{
  const pagina = Math.max(parseInt(req.query.page, 10) || 1, 1)
  const q = (req.query.q || '').trim()
  let where = ''
  const params = []
  if(q){
    params.push(`%${q}%`)
    where = 'WHERE nombre ILIKE $1 OR telefono ILIKE $1'
  }
  try{
    const total = await pool.query(`SELECT COUNT(*)::int AS total FROM clientes ${where}`, params)
    const result = await pool.query(`
      SELECT * FROM clientes
      ${where}
      ORDER BY created_at DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}
    `, [...params, POR_PAGINA, (pagina - 1) * POR_PAGINA])

    const totalClientes = total.rows[0].total
    res.json({
      clientes: result.rows,
      pagina,
      porPagina: POR_PAGINA,
      total: totalClientes,
      totalPaginas: Math.ceil(totalClientes / POR_PAGINA)
    })
  }catch(e){
    console.error(e)
    res.status(500).json({ error: 'Error consultando clientes' })
  }
})

router.post('/', authMiddleware, sanitizeInput, async (req,res)=>{
  const { nombre, telefono, correo, servicio } = req.body
  if(!nombre || !telefono) return res.status(400).json({ error: 'Nombre y telefono requeridos' })

  try{
    const existe = await pool.query(
      'SELECT id FROM clientes WHERE LOWER(telefono) = LOWER($1) AND LOWER(correo) = LOWER($2)',
      [telefono, correo]
    )
    if(existe.rows.length > 0) return res.status(409).json({ error: 'Cliente ya existe' })

    const result = await pool.query(`
      INSERT INTO clientes (nombre, telefono, correo, ultimo_servicio)
      VALUES ($1,$2,$3,$4)
      RETURNING *
    `, [nombre, telefono, correo, servicio || null])

    broadcast({ type: 'cliente_agregado', cliente: result.rows[0] })
    res.status(201).json({ message: 'Cliente agregado', cliente: result.rows[0] })
  }catch(e){
    console.error(e)
    res.status(500).json({ error: 'Error guardando cliente' })
  }
})

router.patch('/:id', authMiddleware, sanitizeInput, async (req,res)=>{
  const { nombre, telefono, correo, ultimo_servicio, visitas, total_gastado } = req.body

  try{
    if(correo !== undefined){
      const dup = await pool.query('SELECT id FROM clientes WHERE correo = $1 AND id <> $2', [correo, req.params.id])
      if(dup.rows.length > 0) return res.status(409).json({ error: 'El correo ya está registrado por otro cliente' })
    }
    if(telefono !== undefined){
      const dup = await pool.query('SELECT id FROM clientes WHERE telefono = $1 AND id <> $2', [telefono, req.params.id])
      if(dup.rows.length > 0) return res.status(409).json({ error: 'El teléfono ya está registrado por otro cliente' })
    }

    const updates = {}
    if(nombre !== undefined) updates.nombre = nombre
    if(telefono !== undefined) updates.telefono = telefono
    if(correo !== undefined) updates.correo = correo
    if(ultimo_servicio !== undefined) updates.ultimo_servicio = ultimo_servicio
    if(visitas !== undefined) updates.visitas = Number(visitas)
    if(total_gastado !== undefined) updates.total_gastado = total_gastado

    const keys = Object.keys(updates)
    if(keys.length === 0) return res.status(400).json({ error: 'No hay campos para actualizar' })

    const setClause = keys.map((k,i)=> `${k} = $${i+1}`).join(', ')
    const values = [...Object.values(updates), req.params.id]

    const result = await pool.query(`
      UPDATE clientes SET ${setClause}
      WHERE id = $${keys.length + 1}
      RETURNING *
    `, values)

    if(result.rows.length === 0) return res.status(404).json({ error: 'Cliente no encontrado' })
    broadcast({ type: 'cliente_actualizado', cliente: result.rows[0] })
    res.json({ message: 'Cliente actualizado', cliente: result.rows[0] })
  }catch(e){
    console.error(e)
    if(e.code === '23505') return res.status(409).json({ error: 'El correo ya está registrado por otro cliente' })
    res.status(500).json({ error: 'Error actualizando cliente' })
  }
})

export default router
