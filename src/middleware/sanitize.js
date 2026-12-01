
import { body, validationResult } from 'express-validator'
import sanitizeHtml from 'sanitize-html'

export function sanitizeInput(req,res,next){
  const clean = (obj) => {
    if(!obj) return
    for(const k in obj){
      if(typeof obj[k]==='string'){
        obj[k] = sanitizeHtml(obj[k], { allowedTags: [], allowedAttributes: {} }).trim().slice(0,2000)
      } else if(typeof obj[k]==='object' && obj[k]!==null){
        clean(obj[k])
      }
    }
  }
  clean(req.body); clean(req.query); clean(req.params)
  next()
}

export const validateReserva = [
  body('nombre').isString().isLength({min:2,max:100}).trim(),
  body('telefono').isString().isLength({min:7,max:30}).trim(),
  body('servicio').isString().isLength({min:2,max:120}).trim(),
  body('correo').isEmail().normalizeEmail(),
  body('fecha').isISO8601(),
  body('horario').isString().isLength({min:3,max:20}).trim(),
  body('notas').optional().isString().isLength({max:500}).trim(),
  (req,res,next)=>{
    const errors = validationResult(req)
    if(!errors.isEmpty()) return res.status(400).json({ error: 'Datos inválidos', details: errors.array() })
    next()
  }
]

export const validateLogin = [
  body('email').isEmail().normalizeEmail(),
  body('password').isString().isLength({min:4,max:100}),
  (req,res,next)=>{
    if(!validationResult(req).isEmpty()) return res.status(400).json({ error: 'Credenciales inválidas' })
    next()
  }
]
