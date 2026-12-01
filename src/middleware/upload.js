
import multer from 'multer'
import path from 'path'
import fs from 'fs'
import { fileURLToPath } from 'url'
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const pagosDir = path.join(__dirname, '../../uploads/pagos')

function carpetaPorFecha(){
  const hoy = new Date()
  return path.join(pagosDir, String(hoy.getFullYear()), String(hoy.getMonth()+1).padStart(2,'0'))
}

const storage = multer.diskStorage({
  destination: (req,file,cb)=>{
    const dir = carpetaPorFecha()
    fs.mkdirSync(dir, { recursive: true })
    cb(null, dir)
  },
  filename: (req,file,cb)=>{
    const ext = path.extname(file.originalname).toLowerCase()
    cb(null, `pago_${Date.now()}_${Math.round(Math.random()*1e9)}${ext}`)
  }
})
function fileFilter(req,file,cb){
  if(['image/jpeg','image/png','image/webp','image/jpg'].includes(file.mimetype)) cb(null,true)
  else cb(new Error('Solo JPG/PNG/WEBP'), false)
}
export const upload = multer({ storage, fileFilter, limits:{ fileSize: 5*1024*1024 } })
