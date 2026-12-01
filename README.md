# Backend Estefany - PostgreSQL

## Antes usaba JSON, ahora Postgres

### 1. Instalar Postgres y crear DB
createdb estefany_nails

### 2. Configurar .env
cp .env.example .env
# DATABASE_URL=postgresql://postgres:password@localhost:5432/estefany_nails
# JWT_SECRET=...
# ADMIN_EMAIL=admin@estefanypalencia.com
# ADMIN_PASSWORD=admin123

### 3. Instalar y migrar
npm install
npm run migrate  # crea tablas + admin inicial

### 4. Correr
npm run dev

### Seguridad SQL Injection
Todas las queries usan $1,$2 parametros preparados:
pool.query('SELECT * FROM admins WHERE email = $1', [email])
Nunca concatenamos strings. Además sanitize-html + express-validator.

### Tablas
- admins (id uuid, email unique, password_hash)
- reservas (id uuid, nombre, telefono, servicio, correo, fecha DATE, horario, notas TEXT, foto_pago_path, estado, created_at)
- clientes (id uuid, nombre, telefono, correo UNIQUE, ultimo_servicio, visitas, total_gastado)

### Endpoints igual que antes
POST /api/reservas (multipart con fotoPago)
GET /api/reservas (JWT)
PATCH /api/reservas/:id (JWT)
GET /api/clientes (JWT)
POST /api/clientes (JWT)
POST /api/auth/login
