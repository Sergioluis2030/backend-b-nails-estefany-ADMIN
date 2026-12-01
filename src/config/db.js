
import pg from 'pg'
import dotenv from 'dotenv'
dotenv.config()

const { Pool } = pg

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
  max: 20
})

pool.on('connect', ()=> console.log('✅ PostgreSQL conectado'))
pool.on('error', (err)=> console.error('❌ PG error', err))
