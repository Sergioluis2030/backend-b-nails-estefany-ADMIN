import { WebSocketServer, WebSocket } from 'ws'

let wss = null

export function initWebSocket(server){
  wss = new WebSocketServer({ server, path: '/ws' })

  wss.on('connection', (ws)=>{
    console.log('⚡ Cliente WebSocket conectado')
    ws.on('close', ()=> console.log('⚡ Cliente WebSocket desconectado'))
    ws.on('error', ()=> {})
  })

  console.log('⚡ WebSocket listo en /ws')
}

export function broadcast(data){
  if(!wss) return
  const msg = JSON.stringify(data)
  for(const client of wss.clients){
    if(client.readyState === WebSocket.OPEN) client.send(msg)
  }
}