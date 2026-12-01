import nodemailer from 'nodemailer'
import dotenv from 'dotenv'
dotenv.config()

export const transporter = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 587,
  secure: false,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
})

export function enviarEmail({ to, subject, text, html }){
  return transporter.sendMail({
    from: `"Estefany Palencia" <${process.env.EMAIL_USER}>`,
    to,
    subject,
    text,
    html
  })
}