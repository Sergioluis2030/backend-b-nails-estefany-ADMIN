import { makeWASocket, useMultiFileAuthState, DisconnectReason } from '@whiskeysockets/baileys'
import qrcodeDefault from 'qrcode-terminal'
import path from 'path'
import { fileURLToPath } from 'url'

const qrcode = qrcodeDefault?.default || qrcodeDefault

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const AUTH_DIR = path.join(__dirname, '../../baileys_auth_info')
const MI_NUMERO = '51922948959@s.whatsapp.net'
const PANEL_URL = 'https://admin.beautifulnailsestefany.lat/'

let sock = null
let conectado = false
let iniciando = false
let pendientes = []

function formatearFecha(f){
  if(!f) return ''
  const meses = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic']
  let d = null
  if(f instanceof Date && !isNaN(f.getTime())){
    d = f
  } else {
    const m = String(f).match(/^(\d{4})-(\d{2})-(\d{2})/)
    if(m){
      const fromIso = new Date(Number(m[1]), Number(m[2])-1, Number(m[3]))
      if(!isNaN(fromIso.getTime())) d = fromIso
    }
    if(!d){
      const parsed = new Date(String(f))
      if(isNaN(parsed.getTime())) return String(f)
      d = parsed
    }
  }
  return `${d.getDate()} ${meses[d.getMonth()]} ${d.getFullYear()}`
}

function formatearHora(h){
  if(!h) return ''
  if(/AM|PM/i.test(h)) return h
  const [hh, mm] = String(h).split(':').map(Number)
  if(isNaN(hh)) return String(h)
  const meridiano = hh >= 12 ? 'PM' : 'AM'
  const hora12 = hh % 12 === 0 ? 12 : hh % 12
  return `${hora12}:${String(mm).padStart(2,'0')} ${meridiano}`
}

function enviarMensaje(texto){
  if(sock && conectado){
    sock.sendMessage(MI_NUMERO, { text: `${texto}\n\n_Enviado desde Beautiful Nails Estefany._` })
      .then(()=> console.log('📲 Mensaje WhatsApp enviado'))
      .catch(e=> console.error('❌ Error enviando WhatsApp:', e.message))
    return
  }
  pendientes.push(texto)
  console.log('📲 WhatsApp aún no conectado, mensaje encolado')
}

function vaciarCola(){
  while(pendientes.length){
    const texto = pendientes.shift()
    if(sock && conectado){
      sock.sendMessage(MI_NUMERO, { text: `${texto}\n\n_Enviado desde Beautiful Nails Estefany._` })
        .then(()=> console.log('📲 Mensaje WhatsApp enviado'))
        .catch(e=> console.error('❌ Error enviando WhatsApp:', e.message))
    } else {
      pendientes.unshift(texto)
      break
    }
  }
}

export async function iniciarWhatsApp(){
  if(iniciando) return
  iniciando = true
  try{
    const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR)
    sock = makeWASocket({ auth: state, printQRInTerminal: true })

    sock.ev.on('creds.update', saveCreds)

    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update

      if(qr) qrcode.generate(qr, { small: true })

      if(connection === 'close'){
        conectado = false
        const deberiaReconectar = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut
        console.log('📲 Conexión WhatsApp cerrada. Reintentando:', deberiaReconectar)
        sock = null
        iniciando = false
        if(deberiaReconectar) setTimeout(()=> iniciarWhatsApp(), 4000)
      } else if(connection === 'open'){
        conectado = true
        console.log('📲 WhatsApp conectado')
        vaciarCola()
      }
    })
  }catch(e){
    console.error('❌ Error iniciando WhatsApp:', e.message)
  }
}

export async function enviarReservaNuevaWhatsApp(reserva){
  try{
    const texto = `🔔 *¡Nueva reserva en Beautiful Nails Estefany!*

Estefany, alguien acaba de hacer una nueva reserva en tu página. 👇

━━━━━━━━━━━━━━━
*Datos de la reserva:*
👤 Cliente: ${reserva.nombre || '—'}
📞 Teléfono: ${reserva.telefono || '—'}
✉️ Correo: ${reserva.correo || '—'}
💅 Servicio: ${reserva.servicio || '—'}
📅 Fecha: ${formatearFecha(reserva.fecha)}
🕐 Horario: ${formatearHora(reserva.horario)}
${reserva.notas ? `📝 Notas: ${reserva.notas}\n` : ''}━━━━━━━━━━━━━━━

Entra al panel para gestionarla:
👉 ${PANEL_URL}
⏰ No dejes pasar mucho tiempo para confirmarla. 💅`

    enviarMensaje(texto)
  }catch(e){
    console.error('❌ Error preparando WhatsApp:', e.message)
  }
}