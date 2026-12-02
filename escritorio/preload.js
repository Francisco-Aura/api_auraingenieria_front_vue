const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('workmeter', {
  leerConfig: () => ipcRenderer.invoke('config:leer'),
  guardarServidor: servidor => ipcRenderer.invoke('config:servidor', servidor),
  guardarSesion: usuario => ipcRenderer.invoke('sesion:guardar', usuario),
  api: (metodo, ruta, cuerpo) => ipcRenderer.invoke('api:peticion', { metodo, ruta, cuerpo }),
  fijarAlto: (alto, ancho) => ipcRenderer.invoke('ventana:alto', alto, ancho),
  anclar: valor => ipcRenderer.invoke('ventana:anclar', !!valor),
  ocultar: () => ipcRenderer.invoke('ventana:ocultar'),
  salir: () => ipcRenderer.invoke('app:salir'),
  sacudir: () => ipcRenderer.invoke('atencion:sacudir'),
  notificar: (titulo, cuerpo) => ipcRenderer.invoke('atencion:notificar', titulo, cuerpo),
  segundosInactivo: () => ipcRenderer.invoke('atencion:inactivo'),
  marcarSinTarea: sinTarea => ipcRenderer.invoke('atencion:estado', !!sinTarea),
  alInactividad: fn => ipcRenderer.on('inactividad', (_e, datos) => fn(datos)),
  alRegreso: fn => ipcRenderer.on('regreso', (_e, datos) => fn(datos)),
  alCerrando: fn => ipcRenderer.on('cerrando', () => fn()),
  cierreListo: () => ipcRenderer.send('app:cierre-listo')
});
