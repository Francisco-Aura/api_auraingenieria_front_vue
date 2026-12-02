// Lógica del widget. Habla con la API de la intranet a través del proceso principal (window.workmeter).
(() => {
  'use strict';

  const api = window.workmeter;
  const $ = id => document.getElementById(id);

  const REFRESCO_MS = 30000;

  // Aviso de «sin tarea en curso». Los segundos cuentan solo mientras el usuario está usando el equipo.
  const AVISO = {
    revisarMs: 5000,
    usoMaxInactivoS: 30,     // más tiempo sin tocar teclado ni ratón = no está: no se le avisa
    sacudidaPrimeraS: 45,    // la ventana vibra a los 45 s...
    sacudidaCadaS: 120,      // ...y luego cada 2 min
    notificacionPrimeraS: 120, // notificación de Windows a los 2 min...
    notificacionCadaS: 900     // ...y luego cada 15 min
  };

  const estado = {
    vista: 'login',     // vista que se está mostrando: login, principal, ajustes o inactividad
    tareasCargadas: false, // ya se sabe qué tareas tiene (evita avisar de más mientras carga al arrancar)
    avisoActivoS: 0,        // segundos de uso del equipo sin tarea en curso
    proxSacudidaS: AVISO.sacudidaPrimeraS,
    proxNotificacionS: AVISO.notificacionPrimeraS,
    sinTareaMostrado: false, // último valor enviado a la bandeja
    config: null,
    usuario: null,
    estados: [],        // estados del módulo de tareas
    tareas: [],         // tareas del usuario no finalizadas, con `_base` (s) y `_recibida` (ms) para el cronómetro
    ocupado: false,     // hay un cambio de estado en marcha
    vistaAnterior: 'login',
    avisoTimer: null,
    confirmarFin: null,
    modo: 'minimo',
    selectorAbierto: false,
    gruposAbiertos: {}, // clave de categoría-subcategoría de trabajo general → desplegado
    inactividadPendiente: null, // tarea pausada por inactividad a la espera de saber qué se hacía
    cola: [],                // acciones hechas y aún no enviadas al servidor (sin conexión)
    sinConexion: false,
    miniConfirmando: false,  // la píldora pide confirmar el fin de la tarea
    miniAviso: '',           // error que se muestra en la píldora (no cabe el recuadro rojo)
    antesDeLlamada: '',      // tarea que se hacía al descolgar (para decir a cuál se vuelve al colgar)
    antesDeLlamadaId: null,
    llamadaClientes: [],     // clientes que se ofrecen como botones durante la llamada
    cups: { tareaId: null, filas: [] }
  };

  const MAX_FILAS_SELECTOR = 14; // las que quepan: el alto lo da la pantalla (ALTO_MAXIMO)
  const ALTO_FILA_SELECTOR = 44;
  const ALTO_BUSCADOR = 40;
  const ALTO_FILTROS = 40; // fila de desplegables (categoría y cliente)
  // Medidas del menú de filtros (iguales que en estilos.css): hueco de arriba, campo de filtro con su margen y relleno, hueco de abajo, píldora con su borde
  const ALTO_MENU_ARRIBA = 90;
  const ALTO_MENU_CAMPO = 50;
  const ALTO_MENU_ABAJO = 48;
  const ALTO_PILDORA_Y_BORDE = 93;
  let ANCHO_PANEL = 340; // ancho del panel de tareas abierto; main.js lo calcula según la pantalla y llega con la configuración
  let ALTO_MAXIMO = 460; // lo más alto que puede ser la ventana; main.js lo calcula según la pantalla y llega con la configuración
  const ALTO_PIE_SELECTOR = 40;
  const ALTO_MINIMO = 92; // igual que en main.js

  // ---------- Utilidades ----------

  function formatoTiempo(segundos) {
    const s = Math.max(0, Math.floor(segundos));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    return [h, m, r].map(n => String(n).padStart(2, '0')).join(':');
  }

  function formatoCorto(segundos) {
    const s = Math.max(0, Math.floor(segundos));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return h > 0 ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min`;
  }

  function mostrarAviso(texto, ms = 5000) {
    const el = $('aviso');
    el.textContent = texto;
    el.hidden = false;
    estado.miniAviso = texto;
    clearTimeout(estado.avisoTimer);
    estado.avisoTimer = setTimeout(() => { el.hidden = true; estado.miniAviso = ''; pintarMini(); ajustarAltoFormulario(); }, ms);
    pintarMini();
    ajustarAltoFormulario();
  }

  function ocultarAviso() {
    clearTimeout(estado.avisoTimer);
    $('aviso').hidden = true;
    estado.miniAviso = '';
    pintarMini();
    ajustarAltoFormulario();
  }

  function mostrarVista(nombre) {
    estado.vista = nombre;
    for (const id of ['login', 'principal', 'ajustes', 'inactividad', 'cliente', 'registro', 'cups']) $(`vista-${id}`).hidden = id !== nombre;
    if (nombre === 'login' || nombre === 'principal') estado.vistaAnterior = nombre;
    // Login, ajustes, CUPS, llamadas…: se abren como un panel encima de la píldora, que sigue donde estaba
    cerrarSelector();
    $('widget').classList.toggle('formulario', nombre !== 'principal');
    $('widget').classList.toggle('en-login', nombre === 'login'); // sin sesión la píldora no sirve
    if (nombre === 'principal') api.fijarAlto(0); // vuelve a la píldora sola
    else ajustarAltoFormulario();
    pintarAtencion();
  }

  // Login y ajustes: la ventana mide lo que su contenido, sin hueco vacío debajo.
  function ajustarAltoFormulario() {
    setTimeout(() => {
      if (!$('widget').classList.contains('formulario')) return;
      const alto = [...$('widget').children].reduce((t, el) => t + (el.hidden ? 0 : el.offsetHeight), 0);
      api.fijarAlto(alto + 14, true);
    }, 0);
  }

  // Anclado: pegado a la esquina inferior derecha, crece hacia arriba y no se arrastra. Suelto: se mueve donde se quiera.
  function ponerAnclado(anclado) {
    estado.anclado = anclado;
    $('widget').classList.toggle('anclado', anclado);
    for (const id of ['mini-anclar', 'btn-anclar']) {
      const b = $(id);
      b.setAttribute('aria-pressed', String(anclado));
      b.title = anclado ? 'Anclado a la esquina inferior derecha. Pulsa para soltarlo y moverlo'
        : 'Suelto. Pulsa para anclarlo a la esquina inferior derecha';
    }
  }

  // Llamada a la API. Un 401 fuera del login es sesión caducada o cerrada en el servidor:
  // se vuelve a la pantalla de entrada (como hace la intranet).
  async function llamar(metodo, ruta, cuerpo) {
    const r = await api.api(metodo, ruta, cuerpo);
    if (r.estado === 401 && !ruta.startsWith('/usuarios/login') && estado.usuario) {
      await api.guardarSesion(null);
      ponerUsuario(null);
      estado.tareas = [];
      pintar();
      mostrarVista('login');
      mostrarAviso('La sesión ha caducado. Vuelve a entrar.', 8000);
    }
    return r;
  }

  // Convierte una respuesta fallida en un mensaje legible.
  function mensajeError(resp, porDefecto) {
    if (resp.error) return resp.error;
    const d = resp.datos;
    if (d && typeof d === 'object' && (d.error || d.message)) return d.error || d.message;
    if (typeof d === 'string' && d.length < 140) return d;
    return `${porDefecto} (error ${resp.estado})`;
  }

  // ---------- Estados de las tareas ----------

  const estadoQueCuenta = () => estado.estados.find(e => e.cuentaTiempo && !e.estadoFinal);
  const estadoFinal = () => estado.estados.find(e => e.estadoFinal);
  // Corre el cronómetro de la tarea (tramos de tiempo del servidor), no el estado «En progreso»
  const estaCorriendo = t => !!t.cronometroActivo;

  function segundosActuales(t) {
    const base = t._base || 0;
    return estaCorriendo(t) ? base + (Date.now() - t._recibida) / 1000 : base;
  }

  // ---------- Carga de datos ----------

  async function cargarEstados() {
    const r = await llamar('GET', '/tareas/estados');
    if (caido(r)) {
      estado.sinConexion = true;
      const copia = leerJson('workmeter.estados');
      if (!Array.isArray(copia) || !copia.length) throw new Error('Sin conexión con el servidor');
      estado.estados = copia;
      return;
    }
    if (!r.ok) throw new Error(mensajeError(r, 'No se pudieron cargar los estados'));
    estado.estados = Array.isArray(r.datos) ? r.datos : [];
    guardarJson('workmeter.estados', estado.estados);
    if (!estadoQueCuenta()) throw new Error('El módulo de tareas no tiene un estado que cuente tiempo');
  }

  async function cargarTareas({ silencioso = false } = {}) {
    if (!estado.usuario) return;
    // Si al entrar no había estados (módulo sin configurar), se reintenta en cada refresco.
    if (!estado.estados.length) {
      try { await cargarEstados(); } catch (e) { if (!silencioso && estado.usuario) mostrarAviso(e.message); return; }
    }
    // Con acciones sin enviar, el servidor aún no sabe lo último: primero se envían; si no se puede, manda lo local.
    if (estado.cola.length) {
      await vaciarCola();
      if (estado.cola.length || !estado.usuario) return;
    }
    const r = await llamar('GET', `/tareas/usuario/${estado.usuario.id}`);
    if (!estado.usuario) return; // sesión caducada: llamar() ya avisó y volvió al login
    if (caido(r)) {
      estado.sinConexion = true;
      if (!estado.tareas.length) cargarCopiaTareas();
      estado.tareasCargadas = true;
      pintar();
      return;
    }
    if (!r.ok) {
      if (!silencioso) mostrarAviso(mensajeError(r, 'No se pudieron cargar las tareas'));
      return;
    }
    const ahora = Date.now();
    estado.tareas = (Array.isArray(r.datos) ? r.datos : [])
      .filter(t => !t.estadoFinal)
      .map(t => ({ ...t, _base: t.tiempoCronometroSegundos || 0, _recibida: ahora }));
    estado.tareasCargadas = true;
    estado.sinConexion = false;
    guardarCopiaTareas();
    if (!silencioso) ocultarAviso();
    pintar();
  }

  // ---------- Llamadas ----------
  // El botón de teléfono: una llamada interrumpe lo que se hacía. Pulsarlo pausa la tarea y cuenta la llamada; el cliente se indica
  // después, si se quiere, y al colgar se vuelve solo a la tarea anterior. La llamada es una actividad que prepara el servidor
  // (una por categoría y cliente): no hay que crear nada.

  const esLlamada = t => t.tipoSubcategoria === 'GENERAL' && t.subcategoriaCodigo === 'LLAM';
  const llamadaEnCurso = () => { const t = tareaEnCurso(); return t && esLlamada(t) ? t : null; };

  function clientesRecientes() {
    const k = claveUsuario('clientes');
    const lista = k && leerJson(k);
    return Array.isArray(lista) ? lista : [];
  }

  function recordarCliente(cliente) {
    const k = claveUsuario('clientes');
    if (!k || !cliente) return;
    guardarJson(k, [{ id: cliente.id, nombre: cliente.nombre }, ...clientesRecientes().filter(c => c.id !== cliente.id)].slice(0, 8));
  }

  // Clientes que se ofrecen como botones: los últimos elegidos y los de las tareas de la persona.
  function clientesParaLlamada() {
    const cuenta = new Map();
    const suma = (id, nombre, peso) => {
      if (id == null || !nombre) return;
      const c = cuenta.get(id) || { id, nombre, peso: 0 };
      c.peso += peso;
      cuenta.set(id, c);
    };
    estado.tareas.forEach(t => { if (!esLlamada(t)) suma(t.clienteRelacionadoId, t.clienteRelacionadoNombre, 1); });
    clientesRecientes().forEach((c, i) => suma(c.id, c.nombre, 100 - i));
    const lista = [...cuenta.values()].sort((a, b) => b.peso - a.peso).slice(0, 6);
    const actual = llamadaEnCurso();
    if (actual && actual.clienteRelacionadoId != null && !lista.some(c => c.id === actual.clienteRelacionadoId)) {
      lista.unshift({ id: actual.clienteRelacionadoId, nombre: actual.clienteRelacionadoNombre || 'Cliente' });
    }
    return lista;
  }

  // Las llamadas usan la misma cola que el resto: sin conexión se guardan y se envían, en orden, cuando vuelva (con la hora a la que
  // se hicieron). Mientras tanto la pantalla las refleja con una llamada local.
  async function iniciarLlamada() {
    if (!estado.usuario || llamadaEnCurso() || estado.vista !== 'principal') return;
    const previa = tareaEnCurso();
    estado.antesDeLlamada = previa ? previa.titulo : '';
    estado.antesDeLlamadaId = previa ? previa.id : null;
    cerrarSelector();
    await registrar({ tipo: 'llamada', antesId: estado.antesDeLlamadaId });
  }

  const hhmm = ms => new Date(ms).toTimeString().slice(0, 5);

  // La última vez que fueron las HH:MM (hoy, o ayer si aún no han llegado); null si está vacía.
  function horaPasada(texto) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(texto || '');
    if (!m) return null;
    const d = new Date();
    d.setHours(Number(m[1]), Number(m[2]), 0, 0);
    if (d.getTime() > Date.now() + 60000) d.setDate(d.getDate() - 1);
    return d.getTime();
  }

  // Cuelga y vuelve a lo anterior; el último paso es decir de qué cliente era la llamada.
  async function colgar() {
    if (!llamadaEnCurso()) return;
    cerrarSelector();
    const antesId = estado.antesDeLlamadaId;
    estado.antesDeLlamada = '';
    estado.antesDeLlamadaId = null;
    const envio = registrar({ tipo: 'colgar', antesId });
    abrirClienteLlamada();
    await envio;
  }

  // Selector de cliente con buscador: se escribe y se elige de la lista, así que sirve con cualquier número de clientes. Sin escribir
  // ofrece los últimos. Sin conexión busca solo entre los conocidos.
  function crearSelectorCliente(entradaId, listaId, alCambiar) {
    const entrada = $(entradaId);
    const lista = $(listaId);
    const sel = { cliente: null, filas: [], temporizador: null, consulta: 0 };
    const pintarLista = filas => {
      sel.filas = filas;
      lista.innerHTML = filas.length
        ? filas.map(c => `<li data-cliente="${c.id}">${escapar(c.nombre)}</li>`).join('')
        : '<li class="vacio">Ningún cliente coincide.</li>';
      lista.hidden = false;
      ajustarAltoFormulario();
    };
    const conocidos = texto => clientesParaLlamada()
      .filter(c => !texto || c.nombre.toLowerCase().includes(texto.toLowerCase())).slice(0, 6);
    sel.limpiar = () => {
      sel.cliente = null;
      entrada.value = '';
      lista.hidden = true;
      lista.innerHTML = '';
    };
    entrada.addEventListener('focus', () => { if (!sel.cliente && !entrada.value) pintarLista(conocidos('')); });
    entrada.addEventListener('input', () => {
      sel.cliente = null;
      alCambiar();
      clearTimeout(sel.temporizador);
      const texto = entrada.value.trim();
      if (!texto) return pintarLista(conocidos(''));
      if (texto.length < 2) { lista.hidden = true; return; }
      sel.temporizador = setTimeout(async () => {
        const numero = ++sel.consulta;
        const r = await llamar('GET', `/clientes/buscar?q=${encodeURIComponent(texto)}&page=0&size=6`);
        if (numero !== sel.consulta || sel.cliente) return;
        if (!r.ok) return pintarLista(conocidos(texto));
        const contenido = r.datos && Array.isArray(r.datos.content) ? r.datos.content : [];
        pintarLista(contenido.map(c => ({ id: c.id, nombre: c.nombre })));
      }, 250);
    });
    lista.addEventListener('click', ev => {
      const li = ev.target.closest('li[data-cliente]');
      const c = li && sel.filas.find(x => String(x.id) === li.dataset.cliente);
      if (!c) return;
      sel.cliente = c;
      entrada.value = c.nombre;
      lista.hidden = true;
      ajustarAltoFormulario();
      alCambiar();
    });
    return sel;
  }

  let selCliente = null;  // último paso de una llamada
  let selRegistro = null; // llamada registrada a posteriori

  // Lo que se ve mientras dura la llamada: solo colgar.
  function pintarLlamada() {
    const llamada = llamadaEnCurso();
    $('panel-llamada').hidden = !llamada;
    $('fila-llamada').hidden = !!llamada;
    $('lista-cabecera').hidden = !!llamada;
    $('lista').hidden = !!llamada;
    if (!llamada) return;
    const destino = estado.antesDeLlamada ? `Colgar y volver a ${estado.antesDeLlamada}` : 'Colgar';
    $('btn-colgar').textContent = destino;
    $('btn-colgar').title = destino;
    $('btn-colgar').disabled = estado.ocupado;
  }

  // ---------- Último paso de la llamada: el cliente ----------

  function abrirClienteLlamada() {
    selCliente.limpiar();
    mostrarVista('cliente');
    $('cli-buscar').focus();
  }

  async function aceptarClienteLlamada() {
    const cliente = selCliente.cliente;
    mostrarVista('principal');
    if (!cliente) return;
    recordarCliente(cliente);
    await registrar({ tipo: 'cliente', clienteId: cliente.id, nombre: cliente.nombre });
  }

  // ---------- Registrar una llamada que ya ha pasado ----------
  // Para quien no llegó a pulsar el botón: hora de inicio y de fin y, al final, el cliente.

  function abrirRegistro() {
    if (!estado.usuario || llamadaEnCurso() || estado.vista !== 'principal') return;
    selRegistro.limpiar();
    $('reg-inicio').value = '';
    $('reg-fin').value = hhmm(Date.now());
    validarRegistro();
    mostrarVista('registro');
    $('reg-inicio').focus();
  }

  const horasRegistro = () => ({ inicio: horaPasada($('reg-inicio').value), fin: horaPasada($('reg-fin').value) });

  function validarRegistro() {
    const { inicio, fin } = horasRegistro();
    $('reg-guardar').disabled = !(inicio != null && fin != null && inicio < fin);
  }

  async function guardarRegistro() {
    const { inicio, fin } = horasRegistro();
    if (inicio == null || fin == null || inicio >= fin) return mostrarAviso('La llamada tiene que empezar antes de acabar');
    if (fin - inicio > 120 * 60000) return mostrarAviso('Una llamada no puede durar más de 2 horas');
    const cliente = selRegistro.cliente;
    if (cliente) recordarCliente(cliente);
    mostrarVista('principal');
    await registrar({ tipo: 'registrar', inicio, fin: Math.min(fin, Date.now()), clienteId: cliente ? cliente.id : null });
    if (estado.sinConexion) mostrarAviso('Sin conexión: la llamada se anotará cuando vuelva.', 8000);
  }

  // Al volver de una inactividad: «estaba en una llamada» suma ese tiempo a las llamadas, sin crear nada.
  async function inactividadALlamada() {
    const r = await llamar('POST', '/tareas/tiempo/llamada/tarea');
    if (caido(r)) return mostrarAviso('Sin conexión: ahora no se puede asignar a una llamada');
    if (!r.ok) return mostrarAviso(mensajeError(r, 'No se pudo preparar la llamada'));
    const tarea = { ...r.datos, _base: r.datos.tiempoCronometroSegundos || 0, _recibida: Date.now() };
    if (!estado.tareas.some(t => t.id === tarea.id)) estado.tareas.push(tarea);
    return resolverInactividad('LLAMADA', { destinoId: tarea.id });
  }

  // ---------- Acciones ----------

  // Sin respuesta del servidor (caído, sin red, pasarela): la acción se guarda y se envía cuando vuelva.
  const caido = r => r.estado === 0 || r.estado === 502 || r.estado === 503 || r.estado === 504;

  function leerJson(clave) {
    try { return JSON.parse(localStorage.getItem(clave)); } catch (e) { return null; }
  }
  function guardarJson(clave, valor) {
    try { localStorage.setItem(clave, JSON.stringify(valor)); } catch (e) { /* sin almacenamiento: se pierde solo la copia */ }
  }
  const claveUsuario = nombre => (estado.usuario ? `workmeter.${nombre}.${estado.usuario.id}` : null);
  function guardarCola() { const k = claveUsuario('cola'); if (k) guardarJson(k, estado.cola); }
  function guardarCopiaTareas() { const k = claveUsuario('tareas'); if (k) guardarJson(k, estado.tareas); }
  function cargarCopiaTareas() {
    const k = claveUsuario('tareas');
    const copia = k && leerJson(k);
    if (Array.isArray(copia)) estado.tareas = copia;
  }

  // Detiene el cronómetro de una tarea en `hasta` (ms), sumando lo corrido hasta entonces.
  function congelar(t, hasta) {
    if (!estaCorriendo(t)) return;
    t._base = (t._base || 0) + Math.max(0, (hasta - t._recibida) / 1000);
    t._recibida = hasta;
    t.cronometroActivo = false;
  }

  // Refleja la acción en la pantalla al momento, sin esperar al servidor.
  function aplicarLocal(op) {
    const hasta = op.t - (op.inactivo || 0) * 1000;
    if (op.tipo === 'iniciar') {
      estado.tareas.forEach(t => congelar(t, op.t));
      const t = estado.tareas.find(x => x.id === op.tareaId);
      if (t) { t.cronometroActivo = true; t._recibida = op.t; }
    } else if (op.tipo === 'pausar') {
      estado.tareas.forEach(t => congelar(t, hasta));
    } else if (op.tipo === 'finalizar') {
      estado.tareas = estado.tareas.filter(x => x.id !== op.tareaId);
    } else if (op.tipo === 'llamada') {
      estado.tareas.forEach(t => congelar(t, op.t));
      estado.tareas = estado.tareas.filter(t => !t.local);
      estado.tareas.push({
        id: -1, local: true, titulo: 'Llamada', tipoSubcategoria: 'GENERAL', subcategoriaCodigo: 'LLAM',
        cronometroActivo: true, _base: 0, _recibida: op.t
      });
    } else if (op.tipo === 'colgar') {
      const colgo = op.t;
      const c = llamadaEnCurso();
      if (c) congelar(c, colgo);
      estado.tareas = estado.tareas.filter(t => !t.local);
      const antes = op.antesId != null && estado.tareas.find(x => x.id === op.antesId);
      if (antes) { antes.cronometroActivo = true; antes._recibida = colgo; }
    } else if (op.tipo === 'inactividad') {
      // Trabajando suma a la misma tarea y llamada a la elegida; el servidor confirma al refrescar.
      const suma = Math.min(op.segundos || 0, 12 * 3600);
      const destino = op.motivo === 'TRABAJANDO' ? op.origenId : op.motivo === 'LLAMADA' ? op.destinoId : null;
      const t = destino && estado.tareas.find(x => x.id === destino);
      if (t) t._base = (t._base || 0) + suma;
    }
  }

  async function enviarOp(op) {
    // Si la acción se hizo hace rato (estuvo en cola), el servidor recibe cuándo fue; si no, usa su reloj.
    const q = Date.now() - op.t > 5000 ? `instante=${encodeURIComponent(new Date(op.t).toISOString())}` : '';
    if (op.tipo === 'iniciar') return llamar('POST', `/tareas/tiempo/iniciar/${op.tareaId}${q ? '?' + q : ''}`);
    if (op.tipo === 'pausar') {
      const params = [op.inactivo ? `inactivoSegundos=${op.inactivo}` : '', q].filter(Boolean).join('&');
      return llamar('POST', `/tareas/tiempo/pausar${params ? '?' + params : ''}`);
    }
    if (op.tipo === 'llamada') return llamar('POST', `/tareas/tiempo/llamada/iniciar${q ? '?' + q : ''}`);
    if (op.tipo === 'colgar') return llamar('POST', `/tareas/tiempo/llamada/colgar${q ? '?' + q : ''}`);
    if (op.tipo === 'registrar') {
      const iso = ms => encodeURIComponent(new Date(ms).toISOString());
      return llamar('POST', `/tareas/tiempo/llamada/registrar?inicio=${iso(op.inicio)}&fin=${iso(op.fin)}${op.clienteId != null ? `&clienteId=${op.clienteId}` : ''}`);
    }
    if (op.tipo === 'inactividad') {
      const params = [`motivo=${op.motivo}`];
      if (op.destinoId) params.push(`tareaId=${op.destinoId}`);
      if (op.titulo) params.push(`titulo=${encodeURIComponent(op.titulo)}`);
      return llamar('POST', `/tareas/tiempo/inactividad?${params.join('&')}`);
    }
    const fin = estadoFinal();
    if (!fin) return { ok: false, estado: 400, datos: { error: 'No hay un estado final en el módulo de tareas' } };
    return llamar('PATCH', `/tareas/${op.tareaId}/estado`, { estadoId: fin.id, usuarioAccionId: estado.usuario.id });
  }

  let vaciando = false;

  // Envía en orden lo pendiente. Si el servidor no contesta, lo deja guardado y se reintenta solo.
  async function vaciarCola() {
    if (vaciando || !estado.usuario) return;
    vaciando = true;
    const fallos = [];
    try {
      while (estado.cola.length && estado.usuario) {
        const r = await enviarOp(estado.cola[0]);
        if (caido(r)) { estado.sinConexion = true; return; }
        if (r.estado === 401) return; // sesión caducada: se conserva la cola para cuando vuelva a entrar
        estado.cola.shift();
        guardarCola();
        if (!r.ok) fallos.push(mensajeError(r, 'No se pudo enviar una acción'));
      }
      if (estado.usuario) estado.sinConexion = false;
    } finally {
      vaciando = false;
      pintar();
    }
    if (fallos.length) mostrarAviso(fallos[0], 8000);
    await cargarTareas({ silencioso: true });
  }

  async function registrar(...ops) {
    const t = Date.now();
    for (const op of ops) {
      op.t = t;
      aplicarLocal(op);
      estado.cola.push(op);
    }
    guardarCola();
    guardarCopiaTareas();
    pintar();
    await vaciarCola();
  }

  const tareaEnCurso = () => estado.tareas.find(estaCorriendo);

  // La píldora «reanuda» la última tarea con la que se trabajó.
  function recordarUltima(id) {
    try { localStorage.setItem('workmeter.ultima', String(id)); } catch (e) { /* sin almacenamiento: da igual */ }
  }

  function tareaParaReanudar() {
    let ultima = null;
    try { ultima = Number(localStorage.getItem('workmeter.ultima')); } catch (e) { /* idem */ }
    const posibles = estado.tareas.filter(t => !t.estadoBloqueo && !esLlamada(t));
    return posibles.find(t => t.id === ultima) || ordenar(posibles)[0] || null;
  }

  // Un solo cronómetro a la vez: el servidor cierra el que corriera en otra tarea (también el iniciado desde la intranet).
  function iniciar(tarea) {
    recordarUltima(tarea.id);
    return registrar({ tipo: 'iniciar', tareaId: tarea.id });
  }

  function pausar(tarea) {
    recordarUltima(tarea.id);
    return registrar({ tipo: 'pausar', tareaId: tarea.id });
  }

  // Pausa por inactividad: el servidor recorta el tramo al momento en que dejó de haber actividad.
  // Un bloqueo de pantalla (segundos = 0) pausa sin recortar; al desbloquear llega el tiempo que estuvo fuera.
  async function pausarPorInactividad({ segundos, motivo }) {
    if (!estado.usuario) return;
    await cargarTareas({ silencioso: true });
    const t = tareaEnCurso();
    if (!t) return;
    if (motivo === 'inactividad') estado.inactividadPendiente = { origenId: t.id };
    await registrar({ tipo: 'pausar', tareaId: t.id, inactivo: Math.max(0, Math.round(segundos)) });
    const min = Math.round(segundos / 60);
    const causa = motivo === 'inactividad' ? `${min} min sin actividad`
      : motivo === 'suspension' ? 'equipo suspendido' : 'pantalla bloqueada';
    mostrarAviso(`Cronómetro pausado (${causa}).`, 15000);
  }

  // ---------- Al volver de una inactividad ----------

  function verPaso(paso) {
    $('inact-opciones').hidden = paso !== 'motivo';
    $('inact-trabajo').hidden = paso !== 'trabajo';
    $('inact-form-llamada').hidden = paso !== 'destino';
    ajustarAltoFormulario();
  }

  function abrirDialogoInactividad(segundos) {
    const p = estado.inactividadPendiente;
    if (!p || !estado.usuario || tareaEnCurso()) { estado.inactividadPendiente = null; return; }
    p.segundos = segundos;
    $('inact-tiempo').textContent = formatoCorto(segundos);
    const origen = estado.tareas.find(t => t.id === p.origenId);
    $('inact-misma').title = origen ? origen.titulo : '';
    verPaso('motivo');
    mostrarVista('inactividad');
  }

  function abrirDestino() {
    const p = estado.inactividadPendiente;
    const otras = ordenar(estado.tareas.filter(t => t.id !== p.origenId && !t.estadoBloqueo && !esLlamada(t)));
    $('inact-tarea').innerHTML = otras.map(t => `<option value="${t.id}">${escapar(t.titulo)}</option>`).join('');
    verPaso('destino');
  }

  async function resolverInactividad(motivo, destino = {}) {
    const p = estado.inactividadPendiente;
    if (!p) return;
    estado.inactividadPendiente = null;
    mostrarVista('principal');
    await registrar({ tipo: 'inactividad', motivo, origenId: p.origenId, segundos: p.segundos, ...destino });
  }

  function confirmarDestino(ev) {
    ev.preventDefault();
    const id = Number($('inact-tarea').value);
    if (!id) return mostrarAviso('No tienes otra tarea. Elige una actividad.');
    return resolverInactividad('LLAMADA', { destinoId: id });
  }

  function finalizar(tarea) {
    if (!estadoFinal()) return mostrarAviso('No hay un estado final en el módulo de tareas');
    return registrar({ tipo: 'pausar', tareaId: tarea.id }, { tipo: 'finalizar', tareaId: tarea.id });
  }

  // ---------- CUPS que se han mirado ----------
  // Constancia de qué CUPS se han trabajado en la tarea en curso (no se mide tiempo por CUPS).

  async function abrirCups() {
    const t = tareaEnCurso();
    if (!t || !t.clienteRelacionadoId) return;
    const r = await llamar('GET', `/tareas/${t.id}/cups-disponibles`);
    if (caido(r)) return mostrarAviso('Sin conexión: ahora no se pueden anotar CUPS');
    if (!r.ok) return mostrarAviso(mensajeError(r, 'No se pudieron cargar los CUPS'));
    estado.cups = {
      tareaId: t.id,
      filas: (Array.isArray(r.datos) ? r.datos : []).map(x => ({ ...x, marcado: !!x.marcadoHoy, bloqueado: !!x.marcadoHoy }))
    };
    $('cups-titulo').textContent = t.clienteRelacionadoNombre || t.titulo;
    $('cups-buscar').value = '';
    pintarCups();
    mostrarVista('cups');
    $('cups-buscar').focus();
  }

  function cupsVisibles() {
    const texto = $('cups-buscar').value.trim().toLowerCase().replace(/\s+/g, '');
    return estado.cups.filas.map((f, i) => ({ f, i }))
      .filter(({ f }) => !texto || f.cups.toLowerCase().includes(texto) || (f.direccion || '').toLowerCase().replace(/\s+/g, '').includes(texto));
  }

  function pintarCups() {
    const visibles = cupsVisibles();
    $('cups-lista').innerHTML = visibles.length
      ? visibles.map(({ f, i }) => `<li data-i="${i}">
          <input type="checkbox" ${f.marcado ? 'checked' : ''} ${f.bloqueado ? 'disabled' : ''} tabindex="-1" aria-label="${escapar(f.cups)}">
          <div class="cu-info"><div class="cu-cups" title="${escapar(f.cups)}">${escapar(f.cups)}</div>
          <div class="cu-dir">${escapar([f.tipo === 'GAS' ? 'Gas' : '', f.direccion].filter(Boolean).join(' · '))}</div></div>
          ${f.bloqueado ? '<span class="cu-hoy">Hoy</span>' : ''}</li>`).join('')
      : `<li class="vacio">${estado.cups.filas.length ? 'Ningún CUPS coincide.' : 'Este cliente no tiene CUPS.'}</li>`;
    ajustarAltoFormulario();
  }

  async function guardarCups() {
    const nuevos = estado.cups.filas.filter(f => f.marcado && !f.bloqueado).map(f => f.cups);
    if (!nuevos.length) return mostrarAviso('No has marcado ningún CUPS nuevo');
    const boton = $('cups-guardar');
    boton.disabled = true;
    try {
      const r = await llamar('POST', `/tareas/${estado.cups.tareaId}/cups-trabajados`, { cups: nuevos });
      if (caido(r)) return mostrarAviso('Sin conexión: no se han anotado los CUPS');
      if (!r.ok) return mostrarAviso(mensajeError(r, 'No se pudieron anotar los CUPS'));
      mostrarVista('principal');
      for (const btn of [$('btn-cups'), $('ml-cups')]) {
        btn.textContent = `CUPS ✓ ${nuevos.length}`;
        setTimeout(() => { btn.textContent = 'CUPS'; }, 3000);
      }
    } finally {
      boton.disabled = false;
    }
  }

  // ---------- Prioridad (mismos niveles y colores que la tabla de la intranet) ----------

  const PRIORIDADES = { 0: ['Urgente', '⚠'], 1: ['Alta', '▲'], 2: ['Media', '–'], 3: ['Baja', '▼'] };

  // Chip de prioridad; con corto=true solo el icono (el texto va en el tooltip).
  function chipPrioridad(t, corto = false) {
    const n = PRIORIDADES[t.prioridad] ? t.prioridad : 2;
    const [texto, icono] = PRIORIDADES[n];
    return `<span class="prio prio-${n}" title="Prioridad ${texto.toLowerCase()}">${icono}${corto ? '' : ' ' + texto}</span>`;
  }

  // ---------- Pintado ----------

  function textoVencimiento(t) {
    if (!t.fechaVencimiento) return '';
    const f = new Date(t.fechaVencimiento);
    if (isNaN(f)) return '';
    const txt = f.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' });
    return t.vencida ? `<span class="vencida">Vencida ${txt}</span>` : `Vence ${txt}`;
  }

  function escapar(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function ordenar(tareas) {
    return [...tareas].sort((a, b) => {
      if (estaCorriendo(a) !== estaCorriendo(b)) return estaCorriendo(a) ? -1 : 1;
      if ((a.prioridad ?? 2) !== (b.prioridad ?? 2)) return (a.prioridad ?? 2) - (b.prioridad ?? 2);
      const va = a.fechaVencimiento ? new Date(a.fechaVencimiento).getTime() : Infinity;
      const vb = b.fechaVencimiento ? new Date(b.fechaVencimiento).getTime() : Infinity;
      return va - vb;
    });
  }

  function pintar() {
    const enCurso = tareaEnCurso();

    $('punto').classList.toggle('activo', !!enCurso);
    $('actual').classList.toggle('corriendo', !!enCurso);
    const llamada = !!enCurso && esLlamada(enCurso);
    const pausada = enCurso ? null : tareaParaReanudar();
    $('actual-botones').hidden = llamada || (!enCurso && !pausada); // en una llamada, los botones son los de la llamada
    $('btn-reanudar').hidden = !!enCurso;
    $('btn-reanudar').disabled = estado.ocupado;
    $('btn-pausar').hidden = !enCurso;
    $('btn-finalizar').hidden = !enCurso || enCurso.tipoSubcategoria === 'GENERAL';
    $('btn-cups').hidden = !(enCurso && enCurso.clienteRelacionadoId);
    if (enCurso) {
      const etiqueta = llamada ? 'Llamada en curso' : 'En curso';
      $('actual-etiqueta').textContent = estado.sinConexion ? `${etiqueta} · sin conexión` : etiqueta;
      $('actual-titulo').textContent = enCurso.titulo;
      $('actual-titulo').title = enCurso.titulo;
    } else if (pausada) {
      $('actual-etiqueta').textContent = 'En pausa'; // pintarAtencion lo cambia si toca
      $('actual-titulo').textContent = pausada.titulo;
      $('actual-titulo').title = pausada.titulo;
    } else {
      $('actual-etiqueta').textContent = 'Sin tarea en curso'; // pintarAtencion lo cambia a «Sin tarea · elige una» si toca
      $('actual-titulo').textContent = 'Pulsa ▶ en una tarea para empezar';
      $('actual-titulo').title = '';
    }
    $('punto').classList.toggle('sin-conexion', estado.sinConexion);
    $('btn-pausar').disabled = estado.ocupado;
    $('btn-finalizar').disabled = estado.ocupado;
    $('btn-finalizar').textContent = estado.confirmarFin === (enCurso && enCurso.id) ? '¿Seguro?' : 'Finalizar';

    const palabras = normalizar($('filtro').value).split(/\s+/).filter(Boolean);
    // Las llamadas las prepara el servidor y no llenan la lista: solo se ve la que está en curso
    const visibles = ordenar(estado.tareas).filter(t => (!esLlamada(t) || estaCorriendo(t)) && (() => {
      const texto = normalizar([t.titulo, t.clienteRelacionadoNombre, t.clientePotencialNombre,
        t.categoriaNombre, t.subcategoriaNombre].filter(Boolean).join(' '));
      return palabras.every(p => texto.includes(p));
    })());

    const lista = $('lista');
    if (!visibles.length) {
      lista.innerHTML = `<li class="vacio">${estado.tareas.length ? 'Ninguna tarea coincide.' : 'No tienes tareas pendientes.'}</li>`;
    } else {
      lista.innerHTML = agrupar(visibles).map(fila => {
        if (!fila.grupo) return htmlTareaLista(fila.tareas[0], false);
        const abierto = grupoAbierto(fila, palabras.length > 0);
        const corriendo = fila.tareas.some(estaCorriendo);
        return `
          <li class="tarea grupo${corriendo ? ' corriendo' : ''}" data-grupo="${fila.clave}" tabindex="0" role="button" aria-expanded="${abierto}">
            <div class="tarea-info">
              <div class="tarea-titulo"><span class="grupo-flecha" aria-hidden="true">${abierto ? '▾' : '▸'}</span>${escapar(fila.tareas[0].subcategoriaNombre)}</div>
              <div class="tarea-meta">${fila.tareas.length} clientes · ${escapar(fila.tareas[0].categoriaNombre || '')}</div>
            </div>
            <span class="tarea-tiempo" data-tiempo-grupo="${fila.clave}">${formatoCorto(segundosGrupo(fila))}</span>
          </li>${abierto ? fila.tareas.map(t => htmlTareaLista(t, true)).join('') : ''}`;
      }).join('');
    }
    pintarLlamada();
    pintarMini();
    pintarCronometro();
  }

  // ▶ y ❚❚ dibujados, no como texto: la fuente los deja descentrados. El triángulo va algo a la derecha para que su peso quede en el centro.
  function iconoPlay(pausa) {
    return pausa
      ? '<svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><rect x="1.6" y="1" width="2.6" height="8" rx=".5"/><rect x="5.8" y="1" width="2.6" height="8" rx=".5"/></svg>'
      : '<svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><path d="M2.7 .6 9.8 5 2.7 9.4z"/></svg>';
  }

  function htmlTareaLista(t, hija) {
    const corriendo = estaCorriendo(t);
    const cliente = t.clienteRelacionadoNombre || t.clientePotencialNombre || '';
    // El vencimiento va primero: es lo que no debe quedar cortado en una línea estrecha.
    const meta = [chipPrioridad(t), textoVencimiento(t), escapar(t.estadoNombre), cliente && escapar(cliente)].filter(Boolean).join(' · ');
    return `
      <li class="tarea${corriendo ? ' corriendo' : ''}${hija ? ' hija' : ''}" data-id="${t.id}" style="--color:${escapar(t.estadoColor || '')}">
        <div class="tarea-info">
          <div class="tarea-titulo" title="${escapar(t.titulo)}">${escapar(t.titulo)}</div>
          <div class="tarea-meta">${meta}</div>
        </div>
        <span class="tarea-tiempo" data-tiempo="${t.id}">${formatoCorto(segundosActuales(t))}</span>
        <button class="btn-play${corriendo ? ' parar' : ''}" data-accion="${corriendo ? 'pausar' : 'iniciar'}"
          title="${corriendo ? 'Pausar' : 'Iniciar cronómetro'}" ${estado.ocupado ? 'disabled' : ''}>${iconoPlay(corriendo)}</button>
      </li>`;
  }

  // Trabajo general (incidencias, dudas…): hay una tarea por cliente. Se junta en una fila por categoría y subcategoría,
  // que se despliega en las de cada cliente. Un grupo de una sola tarea se ve como una tarea normal.
  function agrupar(tareas) {
    const filas = [];
    const grupos = new Map();
    for (const t of tareas) {
      if (t.tipoSubcategoria === 'GENERAL' && t.subcategoriaId && !esLlamada(t)) {
        const clave = `${t.categoriaId}-${t.subcategoriaId}`;
        let fila = grupos.get(clave);
        if (!fila) { fila = { grupo: true, clave, tareas: [] }; grupos.set(clave, fila); filas.push(fila); }
        fila.tareas.push(t);
      } else {
        filas.push({ grupo: false, tareas: [t] });
      }
    }
    return filas.map(f => (f.grupo && f.tareas.length < 2 ? { grupo: false, tareas: f.tareas } : f));
  }

  // Mientras se busca, los grupos se ven abiertos: quien busca quiere ver la coincidencia
  function grupoAbierto(fila, buscando) { return buscando || !!estado.gruposAbiertos[fila.clave]; }
  function segundosGrupo(fila) { return fila.tareas.reduce((suma, t) => suma + segundosActuales(t), 0); }

  // Píldora: la tarea en curso (o la que se reanudaría), su tiempo y un solo botón.
  function pintarMini() {
    const enCurso = tareaEnCurso();
    const objetivo = enCurso || tareaParaReanudar();
    const mini = $('mini');
    mini.classList.toggle('corriendo', !!enCurso);
    mini.classList.toggle('pausa', !enCurso);
    mini.classList.toggle('error', !!estado.miniAviso);
    $('mini-punto').classList.toggle('activo', !!enCurso);

    const prio = $('mini-prio');
    prio.hidden = !objetivo || !!estado.miniAviso || estado.sinConexion || sinTareaAhora() || esLlamada(objetivo);
    const off = $('mini-offline');
    off.hidden = !estado.sinConexion;
    off.textContent = estado.cola.length ? `Sin conexión · ${estado.cola.length} sin enviar` : 'Sin conexión';
    off.title = 'No hay conexión con el servidor. El cronómetro sigue y se enviará al volver.';
    $('mini-punto').classList.toggle('sin-conexion', estado.sinConexion);
    if (objetivo) prio.innerHTML = chipPrioridad(objetivo);

    const titulo = estado.miniAviso || (objetivo ? objetivo.titulo : 'Sin tareas pendientes');
    $('mini-titulo').textContent = titulo;
    $('mini-info').title = estado.miniAviso || (objetivo ? `${objetivo.titulo} — cambiar de tarea` : 'Cambiar de tarea');

    const llamada = !!enCurso && esLlamada(enCurso);
    $('mini-llamada').hidden = llamada;
    $('mini-llamada').disabled = estado.ocupado;
    const play = $('mini-play');
    play.textContent = llamada ? '☎ Colgar' : (enCurso ? '❚❚ Pausar' : '▶ Reanudar');
    play.title = llamada ? 'Colgar y volver a lo anterior' : (enCurso ? 'Pausar' : (objetivo ? `Reanudar: ${objetivo.titulo}` : 'Sin tareas'));
    play.setAttribute('aria-label', llamada ? 'Colgar' : (enCurso ? 'Pausar' : 'Reanudar'));
    play.disabled = estado.ocupado || !objetivo;

    // Finalizar solo con una tarea en curso, y siempre tras confirmar.
    // (una llamada no se finaliza: se cuelga)
    if (!enCurso || llamada) estado.miniConfirmando = false;
    // El trabajo general (incidencias, dudas…) perdura: no se finaliza, solo se pausa
    $('mini-fin').hidden = !enCurso || llamada || enCurso.tipoSubcategoria === 'GENERAL';
    $('mini-fin').disabled = estado.ocupado;
    $('mini-si').disabled = estado.ocupado;
    mini.classList.toggle('confirmando', !!estado.miniConfirmando);
    $('mini-confirmar').hidden = !estado.miniConfirmando;

    if (estado.selectorAbierto) pintarSelector();
    pintarAtencion();
  }

  // ---------- Aviso de «sin tarea en curso» ----------
  // Con el widget abierto y sesión iniciada, que no corra ninguna tarea significa que el tiempo no se está contando.
  // 1) Al momento cambia el aspecto (borde amarillo que late). 2) Si el usuario sigue usando el equipo, la ventana vibra
  // y, más tarde, sale una notificación. Nada de esto ocurre con el usuario ausente, en el aviso de inactividad o fuera de la vista principal.

  const sinTareaAhora = () =>
    !!estado.usuario && estado.tareasCargadas && estado.vista === 'principal' && !estado.inactividadPendiente && !tareaEnCurso();

  function reiniciarAviso() {
    estado.avisoActivoS = 0;
    estado.proxSacudidaS = AVISO.sacudidaPrimeraS;
    estado.proxNotificacionS = AVISO.notificacionPrimeraS;
  }

  function pintarAtencion() {
    const sin = sinTareaAhora();
    $('widget').classList.toggle('atencion', sin);
    $('mini').classList.toggle('atencion', sin);
    $('actual').classList.toggle('atencion', sin);
    // Sin tarea en curso el título deja de ser el de una tarea: así «sin tarea» no parece parte de su nombre
    const aviso = sin && !estado.miniAviso && !estado.sinConexion;
    $('mini-atencion').hidden = true;
    $('mini-titulo').classList.toggle('sin-tarea', aviso);
    if (aviso) $('mini-titulo').textContent = 'Sin tarea en curso';
    if (!tareaEnCurso()) {
      const pausada = !!tareaParaReanudar();
      $('actual-etiqueta').textContent = pausada ? (sin ? 'En pausa · reanuda o elige otra' : 'En pausa') : (sin ? 'Sin tarea · elige una' : 'Sin tarea en curso');
    }
    if (!sin) reiniciarAviso();
    if (sin !== estado.sinTareaMostrado) {
      estado.sinTareaMostrado = sin;
      api.marcarSinTarea(sin);
    }
  }

  async function vigilarSinTarea() {
    if (!sinTareaAhora()) return;
    let inactivo = Infinity;
    try { inactivo = await api.segundosInactivo(); } catch (e) { return; }
    // Mientras se esperaba la respuesta pudo arrancar una tarea o cambiar la vista.
    if (!sinTareaAhora() || !(inactivo < AVISO.usoMaxInactivoS)) return;

    estado.avisoActivoS += AVISO.revisarMs / 1000;
    if (estado.avisoActivoS >= estado.proxNotificacionS) {
      estado.proxNotificacionS += AVISO.notificacionCadaS;
      api.notificar('Workmeter · sin tarea en curso', estado.tareas.length
        ? 'Estás trabajando y no hay ninguna tarea en marcha. Reanuda o elige una para que cuente tu tiempo.'
        : 'Estás trabajando y no tienes ninguna tarea. Asígnate una para que cuente tu tiempo.');
    }
    if (estado.avisoActivoS >= estado.proxSacudidaS) {
      estado.proxSacudidaS += AVISO.sacudidaCadaS;
      api.sacudir();
    }
  }

  // Panel de la píldora: buscador, tareas (la en curso, luego por prioridad) y, al pie, llamada, actualizar y ajustes.
  function abrirSelector() {
    if (estado.vista !== 'principal' || llamadaEnCurso()) return;
    estado.selectorAbierto = true;
    estado.selectorCategoria = '';
    estado.selectorCliente = '';
    estado.selectorIndice = 0;
    $('ml-filtro').value = '';
    $('mini-info').setAttribute('aria-expanded', 'true');
    prepararFiltrosSelector();
    pintarSelector();
    $('ml-filtro').focus();
  }

  const SEP_FILTRO = '¦'; // separa categoría y subcategoría en el valor del desplegable

  // Sin tildes ni mayúsculas, para que «revision» encuentre «Revisión»
  function normalizar(v) { return String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function nombreCorto(c) { return c.replace(/^Gestión /, ''); }

  const nombreCliente = t => t.clienteRelacionadoNombre || t.clientePotencialNombre || '';

  // El texto busca solo en el nombre de la tarea; categoría, subcategoría y cliente se eligen en los desplegables
  const tareasDelSelector = () => {
    const palabras = normalizar($('ml-filtro').value).split(/\s+/).filter(Boolean);
    const [cat, sub] = estado.selectorCategoria.split(SEP_FILTRO);
    return ordenar(estado.tareas.filter(t => !esLlamada(t) || estaCorriendo(t))).filter(t => {
      if (cat && t.categoriaNombre !== cat) return false;
      if (sub && t.subcategoriaNombre !== sub) return false;
      if (estado.selectorCliente && nombreCliente(t) !== estado.selectorCliente) return false;
      const titulo = normalizar(t.titulo);
      return palabras.every(p => titulo.includes(p));
    });
  };

  // Desplegables de categoría/subcategoría y de cliente: solo con las opciones que tienen tareas, y solo si hay algo que elegir.
  function prepararFiltrosSelector() {
    const categorias = new Map();
    const clientes = new Set();
    for (const t of estado.tareas) {
      if (esLlamada(t)) continue;
      if (t.categoriaNombre) {
        if (!categorias.has(t.categoriaNombre)) categorias.set(t.categoriaNombre, new Set());
        if (t.subcategoriaNombre) categorias.get(t.categoriaNombre).add(t.subcategoriaNombre);
      }
      if (nombreCliente(t)) clientes.add(nombreCliente(t));
    }
    estado.opcionesCategorias = categorias;
    estado.opcionesClientes = [...clientes].sort((a, b) => a.localeCompare(b, 'es'));
    const hayCategorias = categorias.size > 1 || [...categorias.values()].some(s => s.size > 1);
    const hayClientes = clientes.size > 1;
    $('ml-categoria').hidden = !hayCategorias;
    $('ml-cliente').hidden = !hayClientes;
    $('ml-filtros').hidden = !(hayCategorias || hayClientes);
    ponerFiltroCategoria('');
    ponerFiltroCliente('');
  }

  // Los filtros se eligen en un menú propio dentro del panel (el desplegable de Windows se sale de la pantalla y no se puede dirigir)
  function ponerFiltroCategoria(valor) {
    estado.selectorCategoria = valor;
    const [cat, sub] = valor.split(SEP_FILTRO);
    $('ml-categoria-texto').textContent = !valor ? 'Todas' : (sub || `Toda ${nombreCorto(cat)}`);
    $('ml-categoria').title = !valor ? 'Filtrar por categoría o subcategoría' : `${nombreCorto(cat)}${sub ? ' › ' + sub : ''}`;
  }

  function ponerFiltroCliente(valor) {
    estado.selectorCliente = valor;
    $('ml-cliente-texto').textContent = valor || 'Todos los clientes';
    $('ml-cliente').title = valor || 'Filtrar por cliente';
  }

  function htmlMenu(tipo) {
    const op = (valor, texto, plano) => `<div class="ml-op${plano ? ' plano' : ''}" role="option" data-valor="${escapar(valor)}">${escapar(texto)}</div>`;
    if (tipo === 'cliente') {
      return op('', 'Todos los clientes', true) + estado.opcionesClientes.map(c => op(c, c, true)).join('');
    }
    return op('', 'Todas', true) + [...estado.opcionesCategorias].map(([cat, subs]) => {
      const corto = nombreCorto(cat);
      return `<div class="ml-op-cab">${escapar(corto)}</div>`
        + op(cat, `Toda ${corto}`)
        + [...subs].sort().map(s => op(cat + SEP_FILTRO + s, s)).join('');
    }).join('');
  }

  function abrirMenu(tipo) {
    estado.menuTipo = tipo;
    const menu = $('ml-menu');
    $('ml-menu-lista').innerHTML = htmlMenu(tipo);
    $('ml-menu-buscar').value = '';
    const actual = tipo === 'cliente' ? estado.selectorCliente : estado.selectorCategoria;
    for (const op of menu.querySelectorAll('.ml-op')) op.classList.toggle('sel', op.dataset.valor === actual);
    menu.hidden = false;
    $('ml-categoria').setAttribute('aria-expanded', String(tipo === 'categoria'));
    $('ml-cliente').setAttribute('aria-expanded', String(tipo === 'cliente'));
    // Con el menú abierto la ventana crece hacia arriba lo que haga falta para que quepa (sin pasar del máximo ni quedar más baja que la lista)
    const lista = $('ml-menu-lista');
    lista.style.flex = 'none';
    const contenido = lista.offsetHeight; // alto natural de las opciones
    lista.style.flex = '';
    const necesario = ALTO_MENU_ARRIBA + contenido + ALTO_MENU_CAMPO + ALTO_MENU_ABAJO + ALTO_PILDORA_Y_BORDE;
    api.fijarAlto(Math.min(ALTO_MAXIMO, Math.max(estado.altoLista || 0, necesario)), ANCHO_PANEL);
    const sel = menu.querySelector('.ml-op.sel');
    if (sel) sel.scrollIntoView({ block: 'nearest' });
    $('ml-menu-buscar').focus(); // se puede escribir para filtrar las opciones
  }

  // Filtra las opciones del menú mientras se escribe (sin tildes ni mayúsculas, todas las palabras) y deja marcada la primera
  function filtrarMenu() {
    const palabras = normalizar($('ml-menu-buscar').value).split(/\s+/).filter(Boolean);
    let cabecera = null;
    let visiblesDelGrupo = 0;
    const cerrarGrupo = () => { if (cabecera) cabecera.hidden = visiblesDelGrupo === 0; };
    for (const el of $('ml-menu-lista').children) {
      if (el.classList.contains('ml-op-cab')) {
        cerrarGrupo();
        cabecera = el;
        visiblesDelGrupo = 0;
        continue;
      }
      // «Todas» / «Todos los clientes» solo cuando no se está filtrando
      const coincide = palabras.length ? palabras.every(p => normalizar(el.textContent).includes(p)) && el.dataset.valor !== '' : true;
      el.hidden = !coincide;
      if (coincide) visiblesDelGrupo++;
    }
    cerrarGrupo();
    const visibles = [...$('ml-menu-lista').querySelectorAll('.ml-op:not([hidden])')];
    $('ml-menu-lista').querySelectorAll('.ml-op.act').forEach(o => o.classList.remove('act'));
    if (palabras.length && visibles[0]) visibles[0].classList.add('act');
    let vacio = $('ml-menu-lista').querySelector('.ml-menu-vacio');
    if (!vacio) {
      vacio = document.createElement('div');
      vacio.className = 'ml-menu-vacio';
      vacio.textContent = 'Ninguna opción coincide';
      $('ml-menu-lista').appendChild(vacio);
    }
    vacio.hidden = visibles.length > 0 || !palabras.length;
  }

  // Flechas y Enter dentro del campo del menú
  function teclaMenu(ev) {
    const visibles = [...$('ml-menu-lista').querySelectorAll('.ml-op:not([hidden])')];
    if (!visibles.length) return;
    const i = visibles.findIndex(o => o.classList.contains('act'));
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      ev.preventDefault();
      const j = (i + (ev.key === 'ArrowDown' ? 1 : -1) + visibles.length) % visibles.length;
      visibles.forEach((o, k) => o.classList.toggle('act', k === j));
      visibles[j].scrollIntoView({ block: 'nearest' });
    } else if (ev.key === 'Enter') {
      ev.preventDefault();
      (visibles[i] || visibles[0]).click();
    }
  }

  function ocultarMenu() {
    $('ml-menu').hidden = true;
    $('ml-categoria').setAttribute('aria-expanded', 'false');
    $('ml-cliente').setAttribute('aria-expanded', 'false');
  }

  function cerrarMenu() {
    if ($('ml-menu').hidden) return;
    ocultarMenu();
    pintarSelector(); // devuelve el alto que toca
  }

  function marcarFilaSelector(indice) {
    const filas = [...$('ml-filas').querySelectorAll('li[data-id], li[data-grupo]')];
    if (!filas.length) return;
    estado.selectorIndice = (indice + filas.length) % filas.length;
    filas.forEach((f, i) => f.classList.toggle('sel', i === estado.selectorIndice));
    filas[estado.selectorIndice].scrollIntoView({ block: 'nearest' });
  }

  function cerrarSelector() {
    if (!estado.selectorAbierto) return;
    estado.selectorAbierto = false;
    ocultarMenu();
    $('mini-lista').hidden = true;
    $('mini-info').setAttribute('aria-expanded', 'false');
    api.fijarAlto(0); // vuelve al alto de la píldora
  }

  function pintarSelector() {
    const filas = agrupar(tareasDelSelector());
    // Mientras se busca o se filtra por subcategoría o cliente, los grupos se ven abiertos
    const buscando = !!$('ml-filtro').value.trim() || estado.selectorCategoria.includes(SEP_FILTRO) || !!estado.selectorCliente;
    const filaHtml = (t, hija) => {
      const corriendo = estaCorriendo(t);
      const cliente = t.clienteRelacionadoNombre || t.clientePotencialNombre || '';
      const detalle = [cliente, t.subcategoriaNombre || t.categoriaNombre].filter(Boolean).map(escapar);
      const vence = textoVencimiento(t);
      if (vence) detalle.push(vence);
      return `<li class="${corriendo ? 'corriendo' : ''}${hija ? ' hija' : ''}" data-id="${t.id}" style="--color:${escapar(t.estadoColor || '')}"
                title="${escapar(t.titulo)}">
                <span class="ml-texto">
                  <span class="ml-titulo">${escapar(t.titulo)}</span>
                  <span class="ml-detalle">${detalle.join(' · ')}</span>
                </span>
                ${chipPrioridad(t, true)}
                <span class="ml-tiempo" data-ml-tiempo="${t.id}">${formatoCorto(segundosActuales(t))}</span>
                <button class="btn-play${corriendo ? ' parar' : ''}" type="button" data-accion="${corriendo ? 'pausar' : 'iniciar'}"
                  title="${corriendo ? 'Pausar' : 'Iniciar cronómetro'}" ${estado.ocupado ? 'disabled' : ''}>${iconoPlay(corriendo)}</button>
              </li>`;
    };
    $('ml-filas').innerHTML = filas.length ? filas.map(fila => {
      if (!fila.grupo) return filaHtml(fila.tareas[0], false);
      const abierto = grupoAbierto(fila, buscando);
      const corriendo = fila.tareas.some(estaCorriendo);
      return `<li class="ml-grupo${corriendo ? ' corriendo' : ''}" data-grupo="${fila.clave}" aria-expanded="${abierto}">
                <span class="ml-texto">
                  <span class="ml-titulo"><span class="grupo-flecha" aria-hidden="true">${abierto ? '▾' : '▸'}</span>${escapar(fila.tareas[0].subcategoriaNombre)}</span>
                  <span class="ml-detalle">${fila.tareas.length} clientes · ${escapar(fila.tareas[0].categoriaNombre || '')}</span>
                </span>
                <span class="ml-tiempo" data-ml-tiempo-grupo="${fila.clave}">${formatoCorto(segundosGrupo(fila))}</span>
              </li>${abierto ? fila.tareas.map(t => filaHtml(t, true)).join('') : ''}`;
    }).join('') : `<li class="ml-vacio">${estado.tareas.length ? 'Ninguna tarea coincide' : 'No tienes tareas pendientes'}</li>`;
    $('mini-lista').hidden = false;
    const enCurso = tareaEnCurso();
    $('ml-cups').hidden = !(enCurso && enCurso.clienteRelacionadoId);
    marcarFilaSelector(Math.min(estado.selectorIndice, Math.max($('ml-filas').querySelectorAll('li[data-id], li[data-grupo]').length - 1, 0)));
    // Alto fijo según el total (con los grupos como están), no según lo filtrado: la ventana no salta mientras se escribe.
    const total = agrupar(estado.tareas.filter(t => !esLlamada(t) || estaCorriendo(t)))
      .reduce((n, f) => n + (f.grupo && estado.gruposAbiertos[f.clave] ? 1 + f.tareas.length : 1), 0);
    const fijo = ALTO_MINIMO + 15 + ALTO_BUSCADOR + ($('ml-filtros').hidden ? 0 : ALTO_FILTROS) + ALTO_PIE_SELECTOR;
    const cabenFilas = Math.max(2, Math.min(MAX_FILAS_SELECTOR, Math.floor((ALTO_MAXIMO - fijo) / ALTO_FILA_SELECTOR)));
    $('ml-filas').style.maxHeight = `${cabenFilas * ALTO_FILA_SELECTOR}px`;
    estado.altoLista = fijo + Math.min(Math.max(total, 1), cabenFilas) * ALTO_FILA_SELECTOR;
    if ($('ml-menu').hidden) api.fijarAlto(estado.altoLista, ANCHO_PANEL);
  }

  // Se llama cada segundo: solo toca los textos que cambian.
  function pintarCronometro() {
    const enCurso = tareaEnCurso();
    const objetivo = enCurso || tareaParaReanudar();
    $('cronometro').textContent = formatoTiempo(objetivo ? segundosActuales(objetivo) : 0);
    $('mini-crono').textContent = formatoTiempo(objetivo ? segundosActuales(objetivo) : 0);
    for (const t of estado.tareas) {
      const ml = document.querySelector(`[data-ml-tiempo="${t.id}"]`);
      if (ml) ml.textContent = formatoCorto(segundosActuales(t));
    }
    for (const t of estado.tareas) {
      const el = document.querySelector(`[data-tiempo="${t.id}"]`);
      if (el) el.textContent = formatoCorto(segundosActuales(t));
    }
    for (const g of agrupar(estado.tareas)) {
      if (!g.grupo) continue;
      const texto = formatoCorto(segundosGrupo(g));
      for (const el of document.querySelectorAll(`[data-tiempo-grupo="${g.clave}"], [data-ml-tiempo-grupo="${g.clave}"]`)) el.textContent = texto;
    }
  }

  // ---------- Sesión ----------

  function ponerUsuario(usuario) {
    estado.usuario = usuario;
    estado.tareasCargadas = false;
    $('usuario').textContent = usuario ? usuario.nombre : '';
  }

  async function entrarEnPrincipal() {
    mostrarVista('principal');
    const guardada = claveUsuario('cola') && leerJson(claveUsuario('cola'));
    estado.cola = Array.isArray(guardada) ? guardada : [];
    try {
      await cargarEstados();
      await cargarTareas();
    } catch (e) {
      // Si la sesión había caducado, ya se avisó y se volvió al login.
      if (estado.usuario) mostrarAviso(e.message || String(e), 8000);
    }
  }

  async function iniciarSesion(ev) {
    ev.preventDefault();
    const boton = $('login-enviar');
    boton.disabled = true;
    boton.textContent = 'Entrando…';
    ocultarAviso();
    try {
      const user = $('login-usuario').value.trim();
      const pass = $('login-clave').value;
      // El backend actual abre la sesión con POST (cookie); uno anterior solo tenía GET con la clave en la URL.
      let r = await api.api('POST', '/usuarios/login', { user, pass });
      if (r.estado === 404 || r.estado === 405) {
        r = await api.api('GET', `/usuarios/login?user=${encodeURIComponent(user)}&pass=${encodeURIComponent(pass)}`);
      }
      if (r.ok && r.datos && r.datos.id != null) {
        $('login-clave').value = '';
        const usuario = r.datos;
        await api.guardarSesion(usuario);
        ponerUsuario(usuario);
        await entrarEnPrincipal();
      } else if (r.estado === 401) {
        mostrarAviso('Usuario o contraseña incorrectos');
      } else {
        mostrarAviso(mensajeError(r, 'No se pudo iniciar sesión'));
      }
    } finally {
      boton.disabled = false;
      boton.textContent = 'Entrar';
    }
  }

  async function cerrarSesion() {
    await api.api('POST', '/usuarios/logout'); // cierra la sesión del servidor; si falla, da igual
    await api.guardarSesion(null);
    ponerUsuario(null);
    estado.tareas = [];
    pintar();
    mostrarVista('login');
  }

  // ---------- Ajustes ----------

  function abrirAjustes() {
    $('ajustes-servidor').value = estado.config.servidor;
    $('btn-cerrar-sesion').hidden = !estado.usuario;
    mostrarVista('ajustes');
  }

  async function guardarAjustes(ev) {
    ev.preventDefault();
    const r = await api.guardarServidor($('ajustes-servidor').value);
    if (!r.ok) return mostrarAviso(r.error);
    estado.config.servidor = r.servidor;
    $('login-servidor').textContent = r.servidor;
    ocultarAviso();
    mostrarVista(estado.vistaAnterior);
    if (estado.usuario) entrarEnPrincipal();
  }

  // ---------- Arranque ----------

  async function init() {
    estado.config = await api.leerConfig();
    $('login-servidor').textContent = estado.config.servidor;
    $('version').textContent = `Workmeter ${estado.config.version}`;
    if (estado.config.altoMaximo) ALTO_MAXIMO = estado.config.altoMaximo;
    if (estado.config.anchoPanel) ANCHO_PANEL = estado.config.anchoPanel;
    $('widget').classList.add('minimo'); // un solo aspecto: la píldora y, encima, el panel que toque
    ponerAnclado(!!estado.config.anclado);
    const alternarAnclado = () => { const v = !estado.anclado; ponerAnclado(v); api.anclar(v); };
    $('mini-anclar').addEventListener('click', alternarAnclado);
    $('btn-anclar').addEventListener('click', alternarAnclado);

    // Eventos
    $('form-login').addEventListener('submit', iniciarSesion);
    $('login-cambiar').addEventListener('click', ev => { ev.preventDefault(); abrirAjustes(); });
    $('btn-ajustes').addEventListener('click', abrirAjustes);
    $('ajustes-volver').addEventListener('click', () => mostrarVista(estado.vistaAnterior));
    $('form-ajustes').addEventListener('submit', guardarAjustes);
    $('btn-cerrar-sesion').addEventListener('click', cerrarSesion);
    $('btn-salir').addEventListener('click', () => api.salir());
    // Cambio hecho desde el menú de la bandeja: main ya ha ajustado la ventana.
    api.alInactividad(d => { if (!estado.ocupado) pausarPorInactividad(d); });
    api.alCerrando(async () => {
      const t = estado.usuario && tareaEnCurso();
      if (t) await Promise.race([registrar({ tipo: 'pausar', tareaId: t.id }), new Promise(r => setTimeout(r, 3000))]);
      api.cierreListo();
    });
    api.alRegreso(d => abrirDialogoInactividad(d.segundos));
    $('inact-trabajando').addEventListener('click', () => verPaso('trabajo'));
    $('inact-personal').addEventListener('click', () => resolverInactividad('BANO'));
    $('inact-misma').addEventListener('click', () => resolverInactividad('TRABAJANDO'));
    $('inact-otra').addEventListener('click', () => abrirDestino());
    $('inact-nueva-btn').addEventListener('click', inactividadALlamada);
    $('inact-atras-trabajo').addEventListener('click', () => verPaso('motivo'));
    $('inact-atras').addEventListener('click', () => verPaso('trabajo'));
    $('inact-form-llamada').addEventListener('submit', confirmarDestino);

    // Píldora: un botón que pausa la tarea en curso o reanuda la última; el título abre el selector.
    $('mini-play').addEventListener('click', () => {
      const enCurso = tareaEnCurso();
      if (enCurso && esLlamada(enCurso)) return colgar();
      if (enCurso) return pausar(enCurso);
      const objetivo = tareaParaReanudar();
      if (objetivo) iniciar(objetivo);
    });
    $('mini-fin').addEventListener('click', () => { cerrarSelector(); estado.miniConfirmando = true; pintarMini(); });
    $('mini-cancelar').addEventListener('click', () => { estado.miniConfirmando = false; pintarMini(); });
    $('mini-si').addEventListener('click', () => {
      const t = tareaEnCurso();
      estado.miniConfirmando = false;
      pintarMini();
      if (t) finalizar(t);
    });
    $('mini-info').addEventListener('click', () => (estado.selectorAbierto ? cerrarSelector() : abrirSelector()));
    $('ml-filtro').addEventListener('input', () => { estado.selectorIndice = 0; pintarSelector(); });
    $('ml-filtro').addEventListener('keydown', ev => {
      if (ev.key === 'ArrowDown') { ev.preventDefault(); marcarFilaSelector(estado.selectorIndice + 1); }
      else if (ev.key === 'ArrowUp') { ev.preventDefault(); marcarFilaSelector(estado.selectorIndice - 1); }
      else if (ev.key === 'Enter') {
        const fila = $('ml-filas').querySelector('li.sel');
        if (fila) fila.click();
      }
    });
    // Pie del panel: lo que estaba en la vista completa
    $('ml-cups').addEventListener('click', () => { cerrarSelector(); abrirCups(); });
    $('ml-registrar').addEventListener('click', () => { cerrarSelector(); abrirRegistro(); });
    $('ml-refrescar').addEventListener('click', () => cargarTareas());
    $('ml-ajustes').addEventListener('click', () => { cerrarSelector(); abrirAjustes(); });
    $('ml-menu-buscar').addEventListener('input', filtrarMenu);
    $('ml-menu-buscar').addEventListener('keydown', teclaMenu);
    const alternarMenu = tipo => (!$('ml-menu').hidden && estado.menuTipo === tipo ? cerrarMenu() : abrirMenu(tipo));
    $('ml-categoria').addEventListener('click', () => alternarMenu('categoria'));
    $('ml-cliente').addEventListener('click', () => alternarMenu('cliente'));
    $('ml-menu').addEventListener('click', ev => {
      const op = ev.target.closest('.ml-op');
      if (!op) return;
      if (estado.menuTipo === 'cliente') ponerFiltroCliente(op.dataset.valor);
      else ponerFiltroCategoria(op.dataset.valor);
      estado.selectorIndice = 0;
      ocultarMenu();
      pintarSelector();
      $('ml-filtro').focus();
    });
    $('ml-filas').addEventListener('click', ev => {
      const fila = ev.target.closest('li[data-id], li[data-grupo]');
      if (!fila) return;
      const boton = ev.target.closest('button[data-accion]');
      if (boton && fila.dataset.id) {
        const t = estado.tareas.find(x => String(x.id) === fila.dataset.id);
        cerrarSelector();
        if (t) boton.dataset.accion === 'iniciar' ? iniciar(t) : pausar(t);
        return;
      }
      if (fila.dataset.grupo) {
        // Desplegar o plegar: la fila se repinta y el selector sigue abierto
        estado.gruposAbiertos[fila.dataset.grupo] = !estado.gruposAbiertos[fila.dataset.grupo];
        pintarSelector();
        $('ml-filtro').focus();
        return;
      }
      const tarea = estado.tareas.find(t => String(t.id) === fila.dataset.id);
      cerrarSelector();
      if (tarea && !estaCorriendo(tarea)) iniciar(tarea);
    });
    document.addEventListener('click', ev => {
      // composedPath: la fila pulsada puede haberse repintado ya y no colgar de la página
      if (estado.selectorAbierto && !ev.composedPath().some(el => el.id === 'mini-lista' || el.id === 'mini-info')) cerrarSelector();
    });
    document.addEventListener('keydown', ev => {
      if (ev.key !== 'Escape') return;
      if (!$('ml-menu').hidden) return cerrarMenu(); // el primer Esc cierra solo el menú
      cerrarSelector();
      if (estado.vista === 'cups' || estado.vista === 'cliente' || estado.vista === 'registro') mostrarVista('principal');
    });
    window.addEventListener('blur', cerrarSelector);

    $('btn-refrescar').addEventListener('click', () => cargarTareas());
    $('filtro').addEventListener('input', pintar);
    // Llamadas
    $('mini-llamada').addEventListener('click', iniciarLlamada);
    $('btn-colgar').addEventListener('click', colgar);
    $('btn-registrar-llamada').addEventListener('click', abrirRegistro);

    // Último paso de la llamada: de qué cliente era
    selCliente = crearSelectorCliente('cli-buscar', 'cli-resultados', () => {});
    $('cli-aceptar').addEventListener('click', aceptarClienteLlamada);
    $('cli-sin').addEventListener('click', () => mostrarVista('principal'));

    // Registrar una llamada que ya ha pasado
    selRegistro = crearSelectorCliente('reg-buscar', 'reg-resultados', () => {});
    $('reg-inicio').addEventListener('input', validarRegistro);
    $('reg-fin').addEventListener('input', validarRegistro);
    $('reg-guardar').addEventListener('click', guardarRegistro);
    $('reg-cancelar').addEventListener('click', () => mostrarVista('principal'));

    // CUPS que se han mirado
    $('btn-cups').addEventListener('click', abrirCups);
    $('cups-buscar').addEventListener('input', pintarCups);
    $('cups-lista').addEventListener('click', ev => {
      const li = ev.target.closest('li[data-i]');
      if (!li) return;
      const fila = estado.cups.filas[Number(li.dataset.i)];
      if (!fila || fila.bloqueado) return;
      fila.marcado = !fila.marcado;
      li.querySelector('input').checked = fila.marcado;
    });
    $('cups-todos').addEventListener('click', () => { cupsVisibles().forEach(({ f }) => { if (!f.bloqueado) f.marcado = true; }); pintarCups(); });
    $('cups-ninguno').addEventListener('click', () => { cupsVisibles().forEach(({ f }) => { if (!f.bloqueado) f.marcado = false; }); pintarCups(); });
    $('cups-guardar').addEventListener('click', guardarCups);
    $('cups-cancelar').addEventListener('click', () => mostrarVista('principal'));

    const alternarGrupo = clave => { estado.gruposAbiertos[clave] = !estado.gruposAbiertos[clave]; pintar(); };
    $('lista').addEventListener('keydown', ev => {
      const grupo = ev.target.closest && ev.target.closest('li.grupo');
      if (grupo && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); alternarGrupo(grupo.dataset.grupo); }
    });
    $('lista').addEventListener('click', ev => {
      const grupo = ev.target.closest('li.grupo');
      if (grupo) return alternarGrupo(grupo.dataset.grupo);
      const boton = ev.target.closest('button[data-accion]');
      if (!boton) return;
      const tarea = estado.tareas.find(t => String(t.id) === boton.closest('.tarea').dataset.id);
      if (!tarea) return;
      boton.dataset.accion === 'iniciar' ? iniciar(tarea) : pausar(tarea);
    });

    $('btn-pausar').addEventListener('click', () => { const t = tareaEnCurso(); if (t) pausar(t); });
    $('btn-reanudar').addEventListener('click', () => { const t = tareaParaReanudar(); if (t) iniciar(t); });
    $('btn-finalizar').addEventListener('click', () => {
      const t = tareaEnCurso();
      if (!t) return;
      // Doble pulsación para no cerrar una tarea por error.
      if (estado.confirmarFin === t.id) {
        estado.confirmarFin = null;
        finalizar(t);
      } else {
        estado.confirmarFin = t.id;
        pintar();
        setTimeout(() => { if (estado.confirmarFin === t.id) { estado.confirmarFin = null; pintar(); } }, 3000);
      }
    });

    // Cronómetro y refresco periódico (los cambios hechos desde la intranet también se ven aquí).
    setInterval(pintarCronometro, 1000);
    setInterval(vigilarSinTarea, AVISO.revisarMs);
    setInterval(() => { if (estado.usuario && !estado.ocupado) cargarTareas({ silencioso: true }); }, REFRESCO_MS);
    // Sin conexión se reintenta más a menudo, para enviar pronto lo guardado.
    setInterval(() => { if (estado.usuario && estado.sinConexion) cargarTareas({ silencioso: true }); }, 10000);
    window.addEventListener('focus', () => { if (estado.usuario && !estado.ocupado) cargarTareas({ silencioso: true }); });

    if (estado.config.usuario && estado.config.usuario.id != null) {
      ponerUsuario(estado.config.usuario);
      await entrarEnPrincipal();
    } else {
      mostrarVista('login');
    }
  }

  init();
})();
