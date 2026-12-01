
import express from 'express'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'
import { pool } from '../config/db.js'
import { validateLogin, sanitizeInput } from '../middleware/sanitize.js'

const router = express.Router()

router.post('/login', sanitizeInput, validateLogin, async (req,res)=>{
  const { email, password } = req.body
  // QUERY PREPARADA - anti SQL injection
  const result = await pool.query('SELECT id, email, password_hash FROM admins WHERE email = $1', [email])
  if(result.rows.length===0) return res.status(401).json({ error: 'Credenciales incorrectas' })

  const admin = result.rows[0]
  const match = await bcrypt.compare(password, admin.password_hash)
  if(!match) return res.status(401).json({ error: 'Credenciales incorrectas' })

  const token = jwt.sign({ id: admin.id, email: admin.email, role: 'admin' }, process.env.JWT_SECRET, { expiresIn: '8h' })
  res.json({ token, admin: { email: admin.email }, expiresIn: '8h' })
})

export default router
