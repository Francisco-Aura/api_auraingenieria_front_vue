// Workmeter: widget de escritorio con el cronómetro de tareas de la intranet.
// Ventana sin marco, siempre encima, que arranca con Windows y recuerda su posición.
const { app, BrowserWindow, Tray, Menu, ipcMain, screen, nativeImage, session, powerMonitor, Notification } = require('electron');
const fs = require('fs');
const path = require('path');

const ANCHO = 340;
const ALTO_MAXIMO_TOPE = 760; // lo más alto que llega el panel que se abre sobre la píldora, aunque la pantalla dé más
const ANCHO_PANEL_TOPE = 580; // ancho del panel de tareas abierto (la píldora sola mide ANCHO)
const ALTO_MINIMO = 92; // píldora: título, tiempo y un botón
const MARGEN = 16;

const CONFIG_POR_DEFECTO = {
  // Dirección de la intranet (el widget añade /api). En desarrollo, el servidor de `npm run serve`.
  servidor: 'http://localhost:8080',
  usuario: null, // { id, nombre, nivelAcceso, ... } de la última sesión; la contraseña nunca se guarda
  arrancarConWindows: true,
  inactividadMin: 2, // minutos sin teclado ni ratón tras los que se pausa el cronómetro (0 = no pausar)
  anclado: true, // pegado a la esquina inferior derecha: crece hacia arriba y no se arrastra
  posicion: null // { x, y }
};

let config = { ...CONFIG_POR_DEFECTO };
let ventana = null;
let bandeja = null;
let saliendo = false;
let sacudiendo = false;
let notificacion = null; // referencia viva mientras se ve (si no, el recolector la puede descartar y no llega el clic)

// ---------- Configuración persistente ----------

function rutaConfig() {
  return path.join(app.getPath('userData'), 'config.json');
}

function cargarConfig() {
  try {
    const leida = JSON.parse(fs.readFileSync(rutaConfig(), 'utf8'));
    config = { ...CONFIG_POR_DEFECTO, ...leida };
  } catch (e) {
    config = { ...CONFIG_POR_DEFECTO };
  }
}

function guardarConfig() {
  try {
    fs.mkdirSync(path.dirname(rutaConfig()), { recursive: true });
    fs.writeFileSync(rutaConfig(), JSON.stringify(config, null, 2));
  } catch (e) {
    console.error('No se pudo guardar la configuración:', e);
  }
}

// ---------- Ventana ----------

function altoActual() {
  return ALTO_MINIMO;
}

// Devuelve una posición que cae dentro de alguna pantalla (por si se desconectó el monitor donde estaba).
function posicionValida(pos, ancho, alto) {
  if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y)) {
    const visible = screen.getAllDisplays().some(d => {
      const a = d.workArea;
      return pos.x + ancho > a.x + 40 && pos.x < a.x + a.width - 40 &&
             pos.y + 40 > a.y && pos.y < a.y + a.height - 40;
    });
    if (visible) return pos;
  }
  const a = screen.getPrimaryDisplay().workArea;
  return { x: a.x + a.width - ancho - MARGEN, y: a.y + MARGEN };
}

// Esquina inferior derecha del área de trabajo (sin la barra de tareas) de la pantalla indicada.
function posicionAnclada(alto, pantalla = screen.getPrimaryDisplay(), ancho = ANCHO) {
  const a = pantalla.workArea;
  return { x: a.x + a.width - ancho - MARGEN, y: a.y + a.height - alto - MARGEN };
}

function crearVentana() {
  const alto = altoActual();
  const pos = config.anclado ? posicionAnclada(alto) : posicionValida(config.posicion, ANCHO, alto);

  ventana = new BrowserWindow({
    width: ANCHO,
    height: alto,
    x: pos.x,
    y: pos.y,
    frame: false,
    transparent: true,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true, // vive en la bandeja, como un widget
    alwaysOnTop: true,
    show: false,
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  // Nivel alto para que quede por encima de otras ventanas, también de las maximizadas.
  ventana.setAlwaysOnTop(true, 'screen-saver');
  ventana.setVisibleOnAllWorkspaces(true);
  ventana.setMenuBarVisibility(false);
  ventana.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  ventana.once('ready-to-show', () => ventana.show());

  // Recordar dónde la deja el usuario (no la posición de mitad de una sacudida).
  ventana.on('moved', () => {
    if (sacudiendo || config.anclado) return;
    const [x, y] = ventana.getPosition();
    config.posicion = { x, y };
    guardarConfig();
  });

  // Es un widget fijo: cerrarla (Alt+F4) solo la oculta; se sale desde la bandeja.
  ventana.on('close', e => {
    if (!saliendo) {
      e.preventDefault();
      ventana.hide();
    }
  });

  // Sin enlaces externos dentro del widget.
  ventana.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  // Apagado o cierre de sesión de Windows: no se puede esperar, pero se avisa para que la pausa quede al menos guardada.
  ventana.on('session-end', () => { if (!ventana.isDestroyed()) ventana.webContents.send('cerrando'); });
  ventana.webContents.on('will-navigate', e => e.preventDefault());
}

function mostrarVentana() {
  if (!ventana) return;
  if (!ventana.isVisible()) ventana.show();
  ventana.focus();
}

// El panel crece hasta lo que deja la pantalla (sin la barra de tareas y con el margen de arriba y de abajo), con un tope
function altoMaximo() {
  const pantalla = ventana && !ventana.isDestroyed() ? screen.getDisplayMatching(ventana.getBounds()) : screen.getPrimaryDisplay();
  return Math.max(ALTO_MINIMO, Math.min(ALTO_MAXIMO_TOPE, pantalla.workArea.height - 2 * MARGEN));
}

// El panel de tareas también crece a lo ancho, para poder leer los títulos: hasta lo que deja la pantalla, con un tope
function anchoPanel() {
  const pantalla = ventana && !ventana.isDestroyed() ? screen.getDisplayMatching(ventana.getBounds()) : screen.getPrimaryDisplay();
  return Math.max(ANCHO, Math.min(ANCHO_PANEL_TOPE, pantalla.workArea.width - 2 * MARGEN));
}

// Cambia el tamaño de la ventana dejando quietos el borde de abajo y el de la derecha: la píldora no se mueve y el panel se abre
// hacia arriba y hacia la izquierda. (Anclada, esos bordes son los de la esquina inferior derecha de la pantalla.)
function ponerAlto(alto, ancho = ANCHO) {
  if (!ventana) return;
  const b = ventana.getBounds();
  const pantalla = screen.getDisplayMatching(b);
  if (config.anclado) {
    const pos = posicionAnclada(alto, pantalla, ancho);
    ventana.setBounds({ x: pos.x, y: pos.y, width: ancho, height: alto });
    return;
  }
  const area = pantalla.workArea;
  const abajo = Math.min(b.y + b.height, area.y + area.height);
  const y = Math.max(area.y, abajo - alto);
  const x = Math.max(area.x, b.x + b.width - ancho);
  ventana.setBounds({ x, y, width: ancho, height: alto });
}

// ---------- Arranque con Windows ----------

function aplicarArranque() {
  // En desarrollo (electron.exe suelto) no se registra: solo la app instalada.
  if (!app.isPackaged) return;
  app.setLoginItemSettings({ openAtLogin: !!config.arrancarConWindows });
}

// ---------- Bandeja ----------

function crearBandeja() {
  const icono = nativeImage
    .createFromPath(path.join(__dirname, 'assets', 'icon.png'))
    .resize({ width: 16, height: 16 });
  bandeja = new Tray(icono);
  bandeja.setToolTip('Workmeter');
  bandeja.on('click', mostrarVentana);
  actualizarMenuBandeja();
}

function actualizarMenuBandeja() {
  if (!bandeja) return;
  bandeja.setContextMenu(Menu.buildFromTemplate([
    { label: 'Mostrar Workmeter', click: mostrarVentana },
    { label: 'Ocultar Workmeter', click: () => { if (ventana && !ventana.isDestroyed()) ventana.hide(); } },
    {
      label: 'Iniciar con Windows',
      type: 'checkbox',
      checked: !!config.arrancarConWindows,
      enabled: app.isPackaged,
      click: item => {
        config.arrancarConWindows = item.checked;
        guardarConfig();
        aplicarArranque();
      }
    },
    { type: 'separator' },
    { label: 'Salir', click: salir }
  ]));
}

// ---------- Inactividad ----------
// Avisa a la ventana de que el usuario lleva `segundos` sin trabajar (sin teclado/ratón, pantalla bloqueada o equipo
// suspendido) para que pause el cronómetro y el servidor recorte el tramo a ese momento.

let inactividadAvisada = false;
let inactivoDesde = null; // cuándo dejó de haber actividad (para decir cuánto estuvo fuera al volver)
let sinActividadDesde = null; // bloqueo o suspensión: cuándo empezó

function avisarInactividad(segundos, motivo) {
  if (ventana && !ventana.isDestroyed()) ventana.webContents.send('inactividad', { segundos: Math.max(0, Math.round(segundos)), motivo });
}

function vigilarInactividad() {
  setInterval(() => {
    const limite = Number(config.inactividadMin) * 60;
    if (!(limite > 0)) return;
    const inactivo = powerMonitor.getSystemIdleTime();
    if (inactivo >= limite) {
      if (!inactividadAvisada) {
        inactividadAvisada = true;
        inactivoDesde = Date.now() - inactivo * 1000;
        avisarInactividad(inactivo, 'inactividad');
      }
    } else {
      if (inactividadAvisada && inactivoDesde != null) {
        // Ha vuelto: la ventana le pregunta qué estaba haciendo.
        const segundos = (Date.now() - inactivoDesde) / 1000;
        mostrarVentana();
        if (ventana && !ventana.isDestroyed()) ventana.webContents.send('regreso', { segundos: Math.round(segundos) });
      }
      inactividadAvisada = false;
      inactivoDesde = null;
    }
  }, 5000);

  // Al bloquear o suspender se pausa ya; al volver se descuenta lo que estuvo fuera (la suspensión no deja hacer la llamada).
  const empezar = () => { if (sinActividadDesde == null) sinActividadDesde = Date.now(); };
  const terminar = motivo => {
    if (sinActividadDesde == null) return;
    const segundos = (Date.now() - sinActividadDesde) / 1000;
    sinActividadDesde = null;
    inactividadAvisada = false;
    if (segundos >= 30) avisarInactividad(segundos, motivo);
  };
  powerMonitor.on('lock-screen', () => { empezar(); avisarInactividad(0, 'bloqueo'); });
  powerMonitor.on('suspend', empezar);
  powerMonitor.on('unlock-screen', () => terminar('bloqueo'));
  powerMonitor.on('resume', () => terminar('suspension'));
}

// ---------- Aviso de «sin tarea en curso» ----------
// La ventana decide cuándo avisar (sabe si hay tarea corriendo); aquí solo están los medios: sacudirse, notificar y
// decir cuánto lleva el usuario sin tocar el equipo.

// Vibración corta de la ventana. Si estaba oculta en la bandeja, sale sin quitarle el foco a lo que el usuario esté haciendo.
function sacudirVentana() {
  if (!ventana || ventana.isDestroyed() || sacudiendo) return;
  if (!ventana.isVisible()) ventana.showInactive();
  const origen = ventana.getBounds();
  const desplazamientos = [-9, 9, -7, 7, -5, 5, -3, 3, 0];
  let i = 0;
  sacudiendo = true;
  const temporizador = setInterval(() => {
    if (!ventana || ventana.isDestroyed()) {
      clearInterval(temporizador);
      sacudiendo = false;
      return;
    }
    // setBounds con el tamaño original en cada paso: con escalado de pantalla, solo mover puede ir cambiando el tamaño.
    ventana.setBounds({ ...origen, x: origen.x + desplazamientos[i] });
    i += 1;
    if (i >= desplazamientos.length) {
      clearInterval(temporizador);
      ventana.setBounds(origen);
      sacudiendo = false;
    }
  }, 35);
}

function notificar(titulo, cuerpo) {
  if (!Notification.isSupported()) return;
  notificacion = new Notification({ title: String(titulo || 'Workmeter'), body: String(cuerpo || ''), silent: true });
  notificacion.on('click', mostrarVentana);
  notificacion.on('close', () => { notificacion = null; });
  notificacion.show();
}

function salir() {
  saliendo = true;
  app.quit();
}

// ---------- IPC ----------

ipcMain.handle('config:leer', () => ({
  servidor: config.servidor,
  usuario: config.usuario,
  anclado: !!config.anclado,
  altoMaximo: altoMaximo(),
  anchoPanel: anchoPanel(),
  empaquetada: app.isPackaged,
  version: app.getVersion()
}));

ipcMain.handle('config:servidor', (_e, servidor) => {
  const limpio = String(servidor || '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\/[^\s/]+/i.test(limpio)) {
    return { ok: false, error: 'La dirección debe empezar por http:// o https://' };
  }
  config.servidor = limpio;
  guardarConfig();
  return { ok: true, servidor: config.servidor };
});

ipcMain.handle('sesion:guardar', (_e, usuario) => {
  config.usuario = usuario || null;
  guardarConfig();
});

// Alto de la ventana mientras se abre el panel sobre la píldora (lista de tareas, login, ajustes…); 0 la deja en la píldora sola.
ipcMain.handle('ventana:alto', (_e, alto, ancho) => {
  const n = Number(alto);
  if (!Number.isFinite(n)) return;
  const a = Number(ancho);
  ponerAlto(Math.max(ALTO_MINIMO, Math.min(Math.round(n), altoMaximo())),
    Number.isFinite(a) ? Math.max(ANCHO, Math.min(Math.round(a), anchoPanel())) : ANCHO);
});

ipcMain.handle('atencion:sacudir', sacudirVentana);
ipcMain.handle('atencion:notificar', (_e, titulo, cuerpo) => notificar(titulo, cuerpo));
ipcMain.handle('atencion:inactivo', () => powerMonitor.getSystemIdleTime());
// El tooltip de la bandeja dice si falta una tarea en curso (se ve aunque la ventana esté oculta).
ipcMain.handle('atencion:estado', (_e, sinTarea) => {
  if (bandeja) bandeja.setToolTip(sinTarea ? 'Workmeter · sin tarea en curso' : 'Workmeter');
});

// Fijar (esquina inferior derecha, crece hacia arriba) o soltar (se arrastra donde se quiera).
ipcMain.handle('ventana:anclar', (_e, valor) => {
  config.anclado = !!valor;
  if (config.anclado && ventana) {
    ponerAlto(ventana.getBounds().height, ventana.getBounds().width);
  } else if (ventana) {
    const [x, y] = ventana.getPosition();
    config.posicion = { x, y }; // al soltarla se queda donde estaba
  }
  guardarConfig();
  return config.anclado;
});

ipcMain.handle('ventana:ocultar', () => ventana && ventana.hide());
ipcMain.handle('app:salir', salir);

// Las peticiones a la API van desde el proceso principal: así no hay CORS ni la página
// del widget necesita hablar con el servidor.
ipcMain.handle('api:peticion', async (_e, { metodo = 'GET', ruta, cuerpo }) => {
  // X-Requested-With: el backend rechaza sin ella cualquier petición que modifique datos (anti-CSRF).
  const cabeceras = { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' };
  if (config.usuario && config.usuario.nombre) {
    // Misma cabecera que pone el front de la intranet en todas las peticiones.
    // Como el navegador, va el nombre tal cual si cabe en latin1 (acentos incluidos); si no, codificado.
    const nombre = String(config.usuario.nombre);
    cabeceras['X-Aura-Usuario-Nombre'] = /^[\u0000-ÿ]*$/.test(nombre) ? nombre : encodeURIComponent(nombre);
  }
  const opciones = { method: metodo, headers: cabeceras, signal: AbortSignal.timeout(15000) };
  if (cuerpo !== undefined) {
    cabeceras['Content-Type'] = 'application/json';
    opciones.body = JSON.stringify(cuerpo);
  }
  try {
    // La sesión del backend va en una cookie HttpOnly que fija el login: se usa el fetch de la sesión de
    // Electron (con su almacén de cookies, que la conserva entre arranques) y no el fetch global.
    opciones.credentials = 'include';
    const resp = await session.defaultSession.fetch(`${config.servidor}/api${ruta}`, opciones);
    const texto = await resp.text();
    if (ruta.startsWith('/usuarios/login')) await session.defaultSession.cookies.flushStore();
    let datos = null;
    try { datos = texto ? JSON.parse(texto) : null; } catch (err) { datos = texto; }
    return { ok: resp.ok, estado: resp.status, datos };
  } catch (err) {
    // Cualquier fallo de fetch (servidor caído, sin red, tiempo agotado) es «sin conexión»: el widget lo trata como tal.
    return { ok: false, estado: 0, datos: null, error: 'No se pudo conectar con el servidor', detalle: String(err) };
  }
});

// ---------- Ciclo de vida ----------

const unica = app.requestSingleInstanceLock();
if (!unica) {
  app.quit();
} else {
  app.on('second-instance', mostrarVentana);

  app.whenReady().then(() => {
    app.setAppUserModelId('es.auraingenieria.workmeter'); // las notificaciones de Windows lo necesitan también sin instalar
    cargarConfig();
    aplicarArranque();
    crearVentana();
    crearBandeja();
    vigilarInactividad();
  });

  // Es un widget residente: no sale al cerrar la ventana.
  app.on('window-all-closed', e => { if (!saliendo) e.preventDefault(); });
  // Antes de salir, la ventana pausa el cronómetro (o lo deja en cola si no hay conexión) y avisa de que ya puede cerrarse.
  let cierreIniciado = false;
  app.on('before-quit', e => {
    saliendo = true;
    if (cierreIniciado || !ventana || ventana.isDestroyed()) return;
    cierreIniciado = true;
    e.preventDefault();
    ipcMain.once('app:cierre-listo', () => app.quit());
    ventana.webContents.send('cerrando');
    setTimeout(() => app.quit(), 4000);
  });
}
