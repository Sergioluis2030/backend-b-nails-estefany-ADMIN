
import jwt from 'jsonwebtoken'
export function authMiddleware(req,res,next){
  const auth = req.headers.authorization
  if(!auth?.startsWith('Bearer ')) return res.status(401).json({ error: 'Token requerido' })
  try{
    const decoded = jwt.verify(auth.split(' ')[1], process.env.JWT_SECRET)
    req.admin = decoded
    next()
  }catch{
    return res.status(401).json({ error: 'Token inválido o expirado' })
  }
}
