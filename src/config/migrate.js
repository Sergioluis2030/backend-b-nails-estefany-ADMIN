
import { pool } from './db.js'

const sql = `
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Tabla admins (para JWT)
CREATE TABLE IF NOT EXISTS admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Tabla reservas
CREATE TABLE IF NOT EXISTS reservas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre VARCHAR(100) NOT NULL,
  telefono VARCHAR(30) NOT NULL,
  servicio VARCHAR(120) NOT NULL,
  correo VARCHAR(255) NOT NULL,
  fecha DATE NOT NULL,
  horario VARCHAR(20) NOT NULL,
  notas TEXT,
  foto_pago_path VARCHAR(500) NOT NULL,
  estado VARCHAR(20) NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','completada','cancelada')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Tabla clientes
CREATE TABLE IF NOT EXISTS clientes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre VARCHAR(100) NOT NULL,
  telefono VARCHAR(30),
  correo VARCHAR(255) NOT NULL,
  ultimo_servicio VARCHAR(120),
  visitas INT DEFAULT 1,
  total_gastado VARCHAR(50) DEFAULT 'S/ 0',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Tabla bloqueos (días completos y horarios puntuales)
CREATE TABLE IF NOT EXISTS bloqueos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fecha DATE NOT NULL,
  hora VARCHAR(5),
  motivo VARCHAR(255),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT chk_bloqueos_hora_formato CHECK (hora IS NULL OR hora ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
);

-- Índices
CREATE INDEX IF NOT EXISTS idx_reservas_fecha ON reservas(fecha);
CREATE INDEX IF NOT EXISTS idx_reservas_estado ON reservas(estado);
CREATE INDEX IF NOT EXISTS idx_clientes_correo ON clientes(correo);
CREATE INDEX IF NOT EXISTS idx_clientes_telefono ON clientes(telefono);
CREATE INDEX IF NOT EXISTS idx_bloqueos_fecha ON bloqueos(fecha);
CREATE UNIQUE INDEX IF NOT EXISTS idx_bloqueos_fecha_dia_completo ON bloqueos(fecha) WHERE hora IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_bloqueos_fecha_hora ON bloqueos(fecha, hora) WHERE hora IS NOT NULL;

-- Un cliente es "el mismo" si coincide telefono Y correo (ya no por correo único)
ALTER TABLE clientes DROP CONSTRAINT IF EXISTS clientes_correo_key;

-- Correo obligatorio en reservas (tablas ya existentes)
UPDATE reservas SET correo = 'sin-correo@beautifulnailsestefany.lat' WHERE correo IS NULL OR correo = '';
ALTER TABLE reservas ALTER COLUMN correo SET NOT NULL;

-- Trigger para updated_at
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_reservas_updated ON reservas;
CREATE TRIGGER trg_reservas_updated
BEFORE UPDATE ON reservas
FOR EACH ROW EXECUTE FUNCTION update_updated_at();
`

async function migrate(){
  try{
    await pool.query(sql)
    console.log('✅ Migraciones OK - tablas creadas')

    // Crear/actualizar admin desde variables de entorno
    const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env
    if(ADMIN_EMAIL && ADMIN_PASSWORD){
      const bcrypt = await import('bcryptjs')
      const hash = await bcrypt.default.hash(ADMIN_PASSWORD, 10)
      await pool.query(`
        INSERT INTO admins (email, password_hash)
        VALUES ($1,$2)
        ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash
      `, [ADMIN_EMAIL, hash])
      console.log(`✅ Admin asegurado: ${ADMIN_EMAIL}`)
    }
    process.exit(0)
  }catch(e){
    console.error('❌ Migración falló', e)
    process.exit(1)
  }
}

migrate()
