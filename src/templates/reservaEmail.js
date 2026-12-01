const BRAND = {
  nombre: 'Beautiful Nails Estefany',
  web: 'https://www.beautifulnailsestefany.lat',
  whatsapp: '+51 922 948 959',
  direccion: 'Los Jazmines 107, dep. 401, Urb. El Rocío, Bellavista, Callao',
  horario: 'Lunes a sábados de 8 am a 6 pm',
  primario: '#B48A4C',
  doradoClaro: '#F6EDDD',
  dorado: '#DFC395',
  cafeOscuro: '#2A221D',
  cafeFondo: '#1F1916',
  texto: '#71614F',
  verificacion: '#059669'
}

const formatearFecha = (fecha) => {
  if (!fecha) return ''
  let d
  if (typeof fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(fecha)){
    const [y, m, dia] = fecha.split('-').map(Number)
    d = new Date(y, m - 1, dia)
  } else {
    d = new Date(fecha)
  }
  if (isNaN(d)) return fecha
  return d.toLocaleDateString('es-PE', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  })
}

const formatearFechaCorta = (fecha) => {
  if (!fecha) return ''
  let d
  if (typeof fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(fecha)){
    const [y, m, dia] = fecha.split('-').map(Number)
    d = new Date(y, m - 1, dia)
  } else {
    d = new Date(fecha)
  }
  if (isNaN(d)) return fecha
  return d.toLocaleDateString('es-PE', { day: 'numeric', month: 'long', year: 'numeric' })
}

const formatearHora = (hora) => {
  if (!hora) return ''
  const m = String(hora).match(/^(\d{1,2}):(\d{2})$/)
  if (!m) return hora
  let h = Number(m[1])
  const sufijo = h >= 12 ? 'p. m.' : 'a. m.'
  h = h % 12 || 12
  return `${h}:${m[2]} ${sufijo}`
}

const CONTENIDO = {
  completada: {
    color: '#059669',
    emoji: '💅',
    titulo: '¡Tu cita está confirmada! 💅✨',
    asunto: '¡Tu cita en Beautiful Nails Estefany está confirmada! 💅✨',
    saludo: `Hola ${'{NOMBRE}'}, ¡queremos contarte que tu cita ha sido reservada con éxito! Estamos muy emocionados de recibirte y consentirte.`,
    detalleLabel: 'A continuación, te detallamos los datos de tu reserva para que los tengas a la mano:',
    extra: `<p style="margin:14px 0 0;color:#71614F;font-size:15px;line-height:1.6;">💡 <strong style="color:#2A221D;">Consejo:</strong> Te recomendamos llegar 10 minutos antes de tu hora programada para que puedas revisar con calma nuestro catálogo y elegir tu tono favorito. Si tienes algún diseño o preferencia en mente, ¡puedes contárnoslo al llegar!</p>
<p style="margin:12px 0 0;color:#71614F;font-size:15px;line-height:1.6;">Si necesitas reprogramar o tienes alguna duda, puedes escribirnos directamente a nuestro WhatsApp oficial: <strong style="color:#2A221D;">+51 922 948 959</strong>.</p>
<p style="margin:12px 0 0;color:#71614F;font-size:15px;line-height:1.6;">¡Te esperamos pronto para dejar tus uñas espectaculares!</p>
<p style="margin:16px 0 0;color:#2A221D;font-size:15px;line-height:1.6;font-style:italic;">Con cariño,<br/>El equipo de Beautiful Nails Estefany</p>`,
    cta: 'Agendar mi próxima cita',
    estadoLabel: 'Confirmada'
  },
  cancelada: {
    color: '#977147',
    emoji: '🌸',
    titulo: 'Tu cita ha sido cancelada',
    asunto: 'Cancelación de tu cita en Beautiful Nails Estefany 🌸',
    saludo: `Hola ${'{NOMBRE}'}, lamentamos informarte que tu cita programada para el {FECHA} a las {HORA} no pudo ser completada con éxito debido a un inconveniente en el registro del sistema. Por esta razón, el horario seleccionado no ha quedado asegurado.`,
    detalleLabel: 'Detalle de tu reserva:',
    extra: `<p style="margin:14px 0 0;color:#71614F;font-size:15px;line-height:1.6;">🔄 <strong style="color:#2A221D;">¿Quieres volver a agendar?</strong> Nos encantaría encontrar un nuevo espacio para consentirte. Puedes revisar la disponibilidad actual de horarios directamente desde nuestra web en <a href="${'BRAND_WEB'}" style="color:#B48A4C;font-weight:700;">beautifulnailsestefany.lat</a> o escribirnos a nuestro WhatsApp oficial <strong style="color:#2A221D;">+51 922 948 959</strong> para ayudarte a reprogramar de inmediato.</p>
<p style="margin:12px 0 0;color:#71614F;font-size:15px;line-height:1.6;">Agradecemos mucho tu comprensión y esperamos verte muy pronto en nuestro estudio.</p>
<p style="margin:16px 0 0;color:#2A221D;font-size:15px;line-height:1.6;font-style:italic;">Atentamente,<br/>El equipo de Beautiful Nails Estefany</p>`,
    cta: 'Volver a agendar',
    estadoLabel: 'Cancelada'
  }
}

const construirDetalle = (reserva, contenido) => {
  const filas = [
    ['💅', 'Servicio', reserva.servicio],
    ['📅', 'Fecha', formatearFechaCorta(reserva.fecha)],
    ['🕒', 'Hora', formatearHora(reserva.horario)]
  ]
  if (reserva.notas) filas.push(['📝', 'Nota', reserva.notas])
  filas.push(['📌', 'Estado', contenido.estadoLabel])

  return filas.map(([icon, label, valor]) => `
    <tr>
      <td style="padding:6px 0;color:#71614F;font-size:14px;width:110px;">${icon} ${label}</td>
      <td style="padding:6px 0;color:#2A221D;font-size:14px;font-weight:600;">${valor}</td>
    </tr>`).join('')
}

/**
 * @param {object} reserva - { nombre, servicio, fecha, horario, notas }
 * @param {'confirmada'|'cancelada'|'completada'} estado
 */
export const buildReservaEmail = (reserva, estado) => {
  const contenido = CONTENIDO[estado] || CONTENIDO.cancelada
  const color = contenido.color
  const emoji = contenido.emoji
  const titulo = contenido.titulo
  const fechaCorta = formatearFechaCorta(reserva.fecha)
  const horaFormateada = formatearHora(reserva.horario)

  const saludo = contenido.saludo
    .replace('{NOMBRE}', reserva.nombre)
    .replace('{FECHA}', fechaCorta)
    .replace('{HORA}', horaFormateada)
  const extra = contenido.extra.replace('BRAND_WEB', BRAND.web)

  const html = `
  <!DOCTYPE html>
  <html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${titulo}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#FCFBF9;font-family:'Plus Jakarta Sans',Roboto,Helvetica,Arial,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#FCFBF9;padding:24px 0;">
      <tr>
        <td align="center">
          <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 6px 24px rgba(42,34,29,0.12);">

            <!-- HEADER -->
            <tr>
              <td style="background:linear-gradient(135deg, #1F1916 0%, #392E28 100%);padding:36px 30px;text-align:center;">
                <h1 style="margin:0;color:#ffffff;font-family:'Playfair Display',Georgia,'Times New Roman',serif;font-size:26px;letter-spacing:1px;font-weight:700;">
                  ${BRAND.nombre}
                </h1>
                <p style="margin:8px 0 0;color:${BRAND.dorado};font-size:13px;letter-spacing:2px;text-transform:uppercase;font-weight:600;">
                  Belleza y elegancia para tus uñas
                </p>
              </td>
            </tr>

            <!-- ICONO / EMOJI ESTADO -->
            <tr>
              <td align="center" style="padding:32px 30px 8px;">
                <div style="width:72px;height:72px;line-height:72px;border-radius:50%;background:${BRAND.doradoClaro};font-size:36px;margin:0 auto;">
                  ${emoji}
                </div>
              </td>
            </tr>

            <!-- TÍTULO -->
            <tr>
              <td align="center" style="padding:8px 30px 0;">
                <h2 style="margin:0;color:${color};font-size:22px;font-weight:700;">
                  ${titulo}
                </h2>
                <p style="margin:10px 0 0;color:${BRAND.texto};font-size:15px;line-height:1.6;">
                  ${saludo}
                </p>
                <p style="margin:12px 0 0;color:${BRAND.texto};font-size:14px;font-weight:600;">
                  ${contenido.detalleLabel}
                </p>
              </td>
            </tr>

            <!-- DETALLE RESERVA -->
            <tr>
              <td style="padding:28px 30px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.doradoClaro};border-radius:12px;padding:4px;">
                  <tr>
                    <td style="padding:20px;">
                      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                        ${construirDetalle(reserva, contenido)}
                      </table>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- TEXTO ADICIONAL -->
            <tr>
              <td style="padding:0 30px;">
                ${extra}
              </td>
            </tr>

            <!-- CTA -->
            <tr>
              <td align="center" style="padding:28px 30px 30px;">
                <a href="${BRAND.web}" target="_blank"
                   style="display:inline-block;background:${BRAND.primario};color:#1F1916;text-decoration:none;padding:14px 34px;border-radius:30px;font-size:15px;font-weight:700;box-shadow:0 4px 14px rgba(180,138,76,0.45);">
                  ${contenido.cta} →
                </a>
              </td>
            </tr>

            <!-- INFO SPA -->
            <tr>
              <td style="background:#F7F4F0;padding:24px 30px;border-top:1px solid #E7E0D8;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td style="font-size:13px;color:${BRAND.texto};line-height:1.8;">
                      <strong style="color:${BRAND.cafeOscuro};">📍 ${BRAND.nombre}</strong><br/>
                      ${BRAND.direccion}<br/>
                      🕒 ${BRAND.horario}<br/>
                      📞 ${BRAND.whatsapp}
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- FOOTER -->
            <tr>
              <td style="background:#1F1916;padding:20px 30px;text-align:center;">
                <p style="margin:0;color:#CDC0B4;font-size:12px;">
                  © ${new Date().getFullYear()} ${BRAND.nombre} · Todos los derechos reservados
                </p>
                <p style="margin:6px 0 0;color:#AA9687;font-size:11px;">
                  Recibes este correo porque agendaste una cita con nosotros.
                </p>
              </td>
            </tr>

          </table>
        </td>
      </tr>
    </table>
  </body>
  </html>
  `

  // Fallback en texto plano (para clientes sin HTML)
  const text = estado === 'completada'
    ? `Hola ${reserva.nombre},\n\n¡Tu cita ha sido reservada con éxito!\n\nServicio: ${reserva.servicio}\nFecha: ${fechaCorta}\nHorario: ${horaFormateada}${reserva.notas ? `\nNota: ${reserva.notas}` : ''}${BRAND.direccion ? `\n\n📍 ${BRAND.direccion}` : ''}\n\n💡 Consejo: Te recomendamos llegar 10 minutos antes de tu hora programada.\n\nSi necesitas reprogramar, escríbenos a nuestro WhatsApp oficial: ${BRAND.whatsapp}.\n\n¡Te esperamos pronto!\nCon cariño,\nEl equipo de ${BRAND.nombre}\n${BRAND.web}`
    : estado === 'cancelada'
    ? `Hola ${reserva.nombre},\n\nLamentamos informarte que tu cita programada para el ${fechaCorta} a las ${horaFormateada} no pudo ser completada con éxito debido a un inconveniente en el registro del sistema.\n\n🔄 ¿Quieres volver a agendar? Revisa la disponibilidad en ${BRAND.web} o escríbenos a ${BRAND.whatsapp}.\n\nAgradecemos tu comprensión.\nAtentamente,\nEl equipo de ${BRAND.nombre}`
    : `Hola ${reserva.nombre},\n\nTu reserva de ${reserva.servicio} para el ${fechaCorta} a las ${horaFormateada} ha sido completada.\n\n¡Gracias por preferirnos!\n${BRAND.web}`

  return { html, text, asunto: contenido.asunto }
}