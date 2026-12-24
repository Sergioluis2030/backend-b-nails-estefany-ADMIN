
import express from 'express'
import http from 'http'
import cors from 'cors'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import dotenv from 'dotenv'
import path from 'path'
import { fileURLToPath } from 'url'
import authRoutes from './routes/auth.js'
import reservasRoutes from './routes/reservas.js'
import clientesRoutes from './routes/clientes.js'
import bloqueosRoutes from './routes/bloqueos.js'
import { initWebSocket } from './config/ws.js'
import { iniciarWhatsApp } from './utils/send-wathsapp.js'

dotenv.config()
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const app = express()
app.set('trust proxy', 1)
const PORT = process.env.PORT || 3001

const allowedOrigins = process.env.FRONTEND_URL
  ? process.env.FRONTEND_URL.split(',').map(s=> s.trim()).filter(Boolean)
  : []
allowedOrigins.push('http://localhost:5173')

app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }))
app.use(cors({ origin: allowedOrigins, credentials: true }))
app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true }))

app.use(rateLimit({ windowMs: 15*60*1000, max: 300 }))

const uploadsPath = path.join(__dirname, '../uploads')
app.use('/uploads', express.static(uploadsPath))

app.use('/api/auth', authRoutes)
app.use('/api/reservas', reservasRoutes)
app.use('/api/clientes', clientesRoutes)
app.use('/api/bloqueos', bloqueosRoutes)

app.get('/api/health', (req,res)=> res.json({ status: 'ok', db: 'postgres', timestamp: new Date() }))

const server = http.createServer(app)
initWebSocket(server)

// Conexión WhatsApp en background (no bloquea el arranque)
iniciarWhatsApp().catch(e=> console.error('❌ No se pudo iniciar WhatsApp:', e.message))

server.listen(PORT, ()=> console.log(`✅ Backend Postgres en http://localhost:${PORT}`))
