<template>
  <div class="tareas-container fade-in">
    <!-- Loading spinner (solo para vista calendario; la vista tabla usa skeleton) -->
    <Spinner :isLoading="cargando && vistaActual !== 'tabla'" />

    <!-- Estadísticas detalladas -->
    <EstadisticasTareasComponent ref="estadisticas" />

    <!-- Panel de tareas con tabla mejorada -->
    <div class="card table-panel">
      <div class="table-header">
        <!-- El título de la pantalla ya está en la barra de arriba. El calendario va en su propio recuadro: no es otra lista de tareas -->
        <div class="vista-toggle">
          <button class="btn-view-toggle" :class="{ active: vistaActual === 'tabla' }" @click="vistaActual = 'tabla'" :title="workmeterActivo ? 'Tareas que se completan' : 'Vista tabla'">
            <i class="fas fa-table"></i>
            <span>{{ workmeterActivo ? 'Tareas' : 'Tabla' }}</span>
          </button>
          <button v-if="workmeterActivo" class="btn-view-toggle" :class="{ active: vistaActual === 'continuo' }" @click="vistaActual = 'continuo'" title="Trabajo sin fin (llamadas, incidencias…), por tipo y cliente">
            <i class="fas fa-infinity"></i>
            <span>Trabajo continuo</span>
          </button>
        </div>
        <div class="vista-toggle">
          <button class="btn-view-toggle" :class="{ active: vistaActual === 'calendario' }" @click="vistaActual = 'calendario'" title="Vista calendario">
            <i class="fas fa-calendar-alt"></i>
            <span>Calendario</span>
          </button>
        </div>
        <div class="table-actions-horizontal">
          <button class="btn btn-refresh" @click="cargarTareas" :disabled="cargando" title="Actualizar datos">
            <i :class="cargando ? 'fas fa-spinner fa-spin' : 'fas fa-sync-alt'"></i>
            <span>Actualizar</span>
          </button>
          <button v-if="vistaActual !== 'calendario'" class="btn btn-export btn-excel" @click="exportarExcel" title="Exportar a Excel">
            <i class="fas fa-file-download"></i>
            <span>Excel</span>
          </button>
          <!-- El botón dice lo que hace al pulsarlo (antes decía lo que se veía). Solo en la
               tabla: el calendario enseña todas las tareas y aquí no hacía nada -->
          <button v-if="vistaActual === 'tabla'" class="btn btn-toggle-completed" :class="{ active: mostrarCompletadas }" @click="mostrarCompletadas = !mostrarCompletadas" :aria-pressed="mostrarCompletadas ? 'true' : 'false'" :title="mostrarCompletadas ? 'Volver a las tareas sin completar' : 'Ver solo las tareas completadas'">
            <i :class="mostrarCompletadas ? 'fas fa-tasks' : 'fas fa-check-circle'"></i>
            <span>{{ mostrarCompletadas ? 'Ver pendientes' : 'Ver completadas' }}</span>
          </button>
          <!-- En «Trabajo continuo» no: lo creado desde aquí aparecería en «Tareas» -->
          <button v-if="vistaActual !== 'continuo'" class="btn btn-create" @click="abrirModalCrearTarea" title="Crear nueva tarea">
            <i class="fas fa-plus-circle"></i>
            <span>Crear tarea</span>
          </button>
        </div>
      </div>

      <TrabajoContinuoView
        v-if="vistaActual === 'continuo'"
        ref="continuo"
        :filas="filasContinuas"
        :formatear-tiempo="formatearTiempo"
        :cargando="cargando"
        @ver-detalle="handleVerDetalle"
        @fijar="toggleFijada"
      />

      <template v-else>
      <div class="table-responsive" v-desborde-tabla>
        <table v-if="vistaActual === 'tabla'" class="data-table data-table--acciones-fijas data-table--compacta" :class="{ 'tabla-sin-tiempo': !workmeterActivo }">
          <thead>
            <tr>
              <th class="sortable th-col-titulo">
                <div class="column-header">
                  <div class="column-title" @click="sortBy('titulo')" tabindex="0" role="button" @keydown.enter.prevent="sortBy('titulo')" @keydown.space.prevent="sortBy('titulo')">
                    <i class="fas fa-text-width mr-2"></i>Título
                    <i :class="getSortIcon('titulo')"></i>
                  </div>
                  <div class="column-filter-container">
                    <input 
                      type="text" 
                      class="column-filter" 
                      v-model="columnFilters.titulo" 
                      @input="aplicarFiltrosDebounced"
                      placeholder="Filtrar..."
                      @click.stop
                    >
                  </div>
                </div>
              </th>
              <th class="sortable th-col-cliente">
                <div class="column-header">
                  <div class="column-title" @click="sortBy('clienteRelacionadoNombre')" tabindex="0" role="button" @keydown.enter.prevent="sortBy('clienteRelacionadoNombre')" @keydown.space.prevent="sortBy('clienteRelacionadoNombre')">
                    <i class="fas fa-building mr-2"></i>Cliente
                    <i :class="getSortIcon('clienteRelacionadoNombre')"></i>
                  </div>
                  <div class="column-filter-container">
                    <input 
                      type="text" 
                      class="column-filter" 
                      v-model="columnFilters.cliente" 
                      @input="aplicarFiltrosDebounced"
                      placeholder="Filtrar..."
                      @click.stop
                    >
                  </div>
                </div>
              </th>
              <th class="sortable th-col-asignado">
                <div class="column-header">
                  <div class="column-title" @click="sortBy('usuarioAsignadoNombre')" tabindex="0" role="button" @keydown.enter.prevent="sortBy('usuarioAsignadoNombre')" @keydown.space.prevent="sortBy('usuarioAsignadoNombre')">
                    <i class="fas fa-user-tie mr-2"></i>Asignado a
                    <i :class="getSortIcon('usuarioAsignadoNombre')"></i>
                  </div>
                  <div class="column-filter-container">
                    <input 
                      type="text" 
                      class="column-filter" 
                      v-model="columnFilters.usuario" 
                      @input="aplicarFiltrosDebounced"
                      placeholder="Filtrar..."
                      @click.stop
                    >
                  </div>
                </div>
              </th>
              <th class="sortable th-col-estado">
                <div class="column-header">
                  <div class="column-title" @click="sortBy('estadoNombre')" tabindex="0" role="button" @keydown.enter.prevent="sortBy('estadoNombre')" @keydown.space.prevent="sortBy('estadoNombre')">
                    <i class="fas fa-tasks mr-2"></i>Estado
                    <i :class="getSortIcon('estadoNombre')"></i>
                  </div>
                  <div class="column-filter-container">
                    <input 
                      type="text" 
                      class="column-filter" 
                      v-model="columnFilters.estado" 
                      @input="aplicarFiltrosDebounced"
                      placeholder="Filtrar..."
                      @click.stop
                    >
                  </div>
                </div>
              </th>
              <th class="sortable th-col-prioridad">
                <div class="column-header">
                  <div class="column-title" @click="sortBy('prioridad')" tabindex="0" role="button" @keydown.enter.prevent="sortBy('prioridad')" @keydown.space.prevent="sortBy('prioridad')">
                    <i class="fas fa-flag mr-2"></i>Prioridad
                    <i :class="getSortIcon('prioridad')"></i>
                  </div>
                  <div class="column-filter-container">
                    <input 
                      type="text" 
                      class="column-filter" 
                      v-model="columnFilters.prioridad" 
                      @input="aplicarFiltrosDebounced"
                      placeholder="Filtrar..."
                      @click.stop
                    >
                  </div>
                </div>
              </th>
              <th class="sortable th-col-categoria">
                <div class="column-header">
                  <div class="column-title" @click="sortBy('categoriaNombre')" tabindex="0" role="button" @keydown.enter.prevent="sortBy('categoriaNombre')" @keydown.space.prevent="sortBy('categoriaNombre')">
                    <i class="fas fa-folder mr-2"></i>Categoría
                    <i :class="getSortIcon('categoriaNombre')"></i>
                  </div>
                  <div class="column-filter-container">
                    <input 
                      type="text" 
                      class="column-filter" 
                      v-model="columnFilters.categoria" 
                      @input="aplicarFiltrosDebounced"
                      placeholder="Filtrar..."
                      @click.stop
                    >
                  </div>
                </div>
              </th>
              <th class="sortable th-col-fecha">
                <div class="column-header">
                  <div class="column-title" @click="sortBy('fechaVencimiento')" tabindex="0" role="button" @keydown.enter.prevent="sortBy('fechaVencimiento')" @keydown.space.prevent="sortBy('fechaVencimiento')">
                    <i class="fas fa-calendar-alt mr-2"></i>Fecha vto.
                    <i :class="getSortIcon('fechaVencimiento')"></i>
                  </div>
                  <div class="column-filter-container">
                    <input 
                      type="text" 
                      class="column-filter" 
                      v-model="columnFilters.fecha" 
                      @input="aplicarFiltrosDebounced"
                      placeholder="Filtrar..."
                      @click.stop
                    >
                  </div>
                </div>
              </th>
              <th v-if="workmeterActivo" class="sortable th-col-tiempo">
                <div class="column-header">
                  <div class="column-title" @click="sortBy('tiempoCronometroSegundos')" tabindex="0" role="button" @keydown.enter.prevent="sortBy('tiempoCronometroSegundos')" @keydown.space.prevent="sortBy('tiempoCronometroSegundos')">
                    <i class="fas fa-stopwatch mr-2"></i>Tiempo
                    <i :class="getSortIcon('tiempoCronometroSegundos')"></i>
                  </div>
                </div>
              </th>
              <th class="th-col-acciones">
                <div class="column-header">
                  <div class="column-title column-title--sin-orden">
                    <i class="fas fa-cogs mr-2"></i>Acciones
                  </div>
                </div>
              </th>
            </tr>
          </thead>
          <tbody>
            <template v-if="cargando">
              <tr v-for="n in 8" :key="'skeleton-' + n" class="skeleton-row">
                <td v-for="col in (workmeterActivo ? 9 : 8)" :key="col"><div class="skeleton-line skeleton-line--md"></div></td>
              </tr>
            </template>
            <template v-for="fila in paginatedFilas" :key="fila.clave">
            <!-- Trabajo general (llamadas, incidencias…): una fila por tipo y, desplegada, una por cliente -->
            <tr v-if="fila.grupo" v-show="!cargando" class="fila-grupo" tabindex="0" role="button"
                :aria-expanded="grupoAbierto(fila) ? 'true' : 'false'"
                @click="alternarGrupo(fila)" @keydown.enter.prevent="alternarGrupo(fila)" @keydown.space.prevent="alternarGrupo(fila)">
              <td class="text-truncate" :title="fila.tareas[0].subcategoriaNombre">
                <span class="titulo-container">
                  <i class="fas grupo-chevron" :class="grupoAbierto(fila) ? 'fa-chevron-down' : 'fa-chevron-right'" aria-hidden="true"></i>
                  <span class="titulo-texto">{{ fila.tareas[0].subcategoriaNombre }}</span>
                </span>
              </td>
              <td class="text-truncate" :title="nombresClientes(fila)">
                <span class="grupo-clientes"><i class="fas fa-user-circle"></i> {{ fila.tareas.length }} clientes</span>
              </td>
              <td class="text-truncate" :title="fila.tareas[0].usuarioAsignadoNombre || '-'">
                <span v-if="fila.tareas[0].usuarioAsignadoNombre">{{ fila.tareas[0].usuarioAsignadoNombre }}</span>
                <span v-else class="text-muted">-</span>
              </td>
              <td><span class="text-muted">-</span></td>
              <td><span class="text-muted">-</span></td>
              <td class="text-truncate" :title="fila.tareas[0].categoriaNombre || '-'">
                <span v-if="fila.tareas[0].categoriaNombre" class="categoria-badge">{{ fila.tareas[0].categoriaNombre }}</span>
                <span v-else class="text-muted">-</span>
              </td>
              <td><span class="text-muted">-</span></td>
              <td v-if="workmeterActivo" class="celda-tiempo" :class="{ 'celda-tiempo--en-curso': grupoEnCurso(fila) }"
                  :title="grupoEnCurso(fila) ? 'Hay un cronómetro en marcha en uno de los clientes' : 'Tiempo activo acumulado de todos los clientes'">
                <span class="tiempo-valor">
                  <span v-if="grupoEnCurso(fila)" class="tiempo-punto" aria-hidden="true"></span>
                  {{ formatearTiempo(segundosGrupo(fila)) }}
                </span>
              </td>
              <td>
                <div class="action-buttons">
                  <button type="button" class="btn-icon" tabindex="-1" :title="grupoAbierto(fila) ? 'Ocultar los clientes' : 'Ver los clientes'"
                          :aria-label="grupoAbierto(fila) ? 'Ocultar los clientes' : 'Ver los clientes'">
                    <i class="fas" :class="grupoAbierto(fila) ? 'fa-angle-up' : 'fa-angle-down'"></i>
                  </button>
                </div>
              </td>
            </tr>
            <tr v-for="tarea in filaVisibles(fila)" v-show="!cargando" :key="tarea.id"
                :class="{ 'tarea-vencida': tarea.vencida, 'tarea-completada': tarea.estadoFinal, 'tarea-fijada': tarea.fijada, 'tarea-hija': fila.grupo }">
              <td class="text-truncate" :title="tarea.titulo">
                <span class="titulo-container">
                  <button class="btn-pin" @click.stop="toggleFijada(tarea)" :title="tarea.fijada ? 'Quitar fijado' : 'Fijar tarea'">
                    <i class="fas fa-thumbtack" :class="{ 'pin-activo': tarea.fijada }"></i>
                  </button>
                  <span class="titulo-texto">{{ tarea.titulo }}</span>
                  <router-link v-if="tarea.proyectoId && tarea.tareaProyectoId" class="chip-proyecto" :to="{ path: '/dashboard/planificador', query: { proyecto: tarea.proyectoId, tarea: tarea.tareaProyectoId } }" :title="'Abrir en el Planificador: ' + tarea.proyectoNombre" @click.stop><i class="fas fa-project-diagram"></i></router-link>
                </span>
              </td>
              <td class="text-truncate" :title="tarea.clienteRelacionadoNombre || tarea.clientePotencialNombre || '-'">
                <div v-if="tarea.clienteRelacionadoNombre || tarea.clientePotencialNombre" class="cliente-cell">
                  <span class="cliente-nombre-truncate">
                    <i class="fas fa-user-circle"></i>
                    {{ tarea.clienteRelacionadoNombre || tarea.clientePotencialNombre }}
                    <span v-if="tarea.clientePotencialNombre && !tarea.clienteRelacionadoNombre" class="potencial-badge" :title="tarea.clientePotencialCif ? `Cliente potencial · CIF ${tarea.clientePotencialCif}` : 'Cliente potencial (no registrado)'">
                      <i class="fas fa-user-clock"></i>
                    </span>
                  </span>
                  <span v-if="tarea.cups" class="cups-badge" :title="tarea.cups">
                    <i class="fas fa-bolt"></i> {{ tarea.cups }}
                  </span>
                </div>
                <span v-else class="text-muted">-</span>
              </td>
              <td class="text-truncate" :title="tarea.usuarioAsignadoNombre || '-'">
                <span v-if="tarea.usuarioAsignadoNombre">{{ tarea.usuarioAsignadoNombre }}</span>
                <span v-else class="text-muted">-</span>
              </td>
              <td>
                <!-- Tarea del Planificador: su estado se cambia allí -->
                <span v-if="tarea.tareaProyectoId" class="estado-badge estado-badge--fijo" title="El estado se gestiona desde el proyecto"
                      :style="{ backgroundColor: tarea.estadoColor, color: colorTextoSobre(tarea.estadoColor) }">
                  <i class="fas fa-lock"></i>
                  {{ tarea.estadoNombre }}
                </span>
                <button v-else-if="opcionesEstado(tarea).length" type="button" class="estado-badge estado-badge--boton"
                        :style="{ backgroundColor: tarea.estadoColor, color: colorTextoSobre(tarea.estadoColor) }"
                        aria-haspopup="dialog" :aria-expanded="popoverAbiertoEn('estado', tarea) ? 'true' : 'false'"
                        :title="'Cambiar el estado de la tarea'" @click.stop="abrirPopover($event, 'estado', tarea)">
                  <i :class="getEstadoIcon(formatearEstadoNombre(tarea.estadoNombre))"></i>
                  {{ tarea.estadoNombre }}
                  <i class="fas fa-chevron-down estado-chevron" aria-hidden="true"></i>
                </button>
                <span v-else class="estado-badge" :style="{ backgroundColor: tarea.estadoColor, color: colorTextoSobre(tarea.estadoColor) }">
                  <i :class="getEstadoIcon(formatearEstadoNombre(tarea.estadoNombre))"></i>
                  {{ tarea.estadoNombre }}
                </span>
              </td>
              <td>
                <span class="prioridad-badge" :class="`prioridad-${tarea.prioridad}`">
                  {{ getPrioridadTexto(tarea.prioridad) }}
                </span>
              </td>
              <td class="text-truncate" :title="tarea.categoriaNombre || '-'">
                <span v-if="tarea.categoriaNombre" class="categoria-badge">{{ tarea.categoriaNombre }}</span>
                <span v-else class="text-muted">-</span>
              </td>
              <td :class="{ 'fecha-vencida': tarea.vencida }">
                {{ formatearFecha(tarea.fechaVencimiento) || '-' }}
              </td>
              <td v-if="workmeterActivo" class="celda-tiempo" :class="{ 'celda-tiempo--en-curso': tareaEnCurso(tarea) }"
                  :title="tareaEnCurso(tarea) ? 'Cronómetro en marcha' : 'Tiempo activo acumulado'">
                <span class="tiempo-valor">
                  <span v-if="tareaEnCurso(tarea)" class="tiempo-punto" aria-hidden="true"></span>
                  {{ formatearTiempo(segundosTarea(tarea)) }}
                </span>
                <small v-if="situacionTiempo(tarea)" class="tiempo-situacion">{{ situacionTiempo(tarea) }}</small>
              </td>
              <td>
                <div class="action-buttons">
                  <!-- Trabajo sobre la tarea: completarla o reabrirla. El cronómetro se maneja solo desde la app Workmeter -->
                  <div class="grupo-trabajo">
                    <button v-if="puedeCompletarRapido(tarea)" type="button" class="btn-icon btn-completar-rapido"
                            :disabled="cambiandoEstadoTarea" aria-haspopup="dialog"
                            title="Completar tarea" aria-label="Completar tarea"
                            @click.stop="abrirPopover($event, 'completar', tarea)">
                      <i class="fas fa-check"></i>
                    </button>
                    <button v-if="puedeReabrir(tarea)" type="button" class="btn-icon btn-reabrir"
                            :disabled="cambiandoEstadoTarea" aria-haspopup="dialog"
                            title="Reabrir tarea" aria-label="Reabrir tarea"
                            @click.stop="abrirPopover($event, 'reabrir', tarea)">
                      <i class="fas fa-undo-alt"></i>
                    </button>
                  </div>
                  <span class="acciones-separador" aria-hidden="true"></span>
                  <button class="btn-icon btn-view" @click="handleVerDetalle(tarea)" title="Ver detalle" aria-label="Ver detalle de tarea">
                    <i class="fas fa-eye"></i>
                  </button>
                  <button v-if="puedeEditarTarea(tarea)" class="btn-icon btn-edit" @click="handleActualizarTarea(tarea)" title="Editar" aria-label="Editar tarea">
                    <i class="fas fa-edit"></i>
                  </button>
                  <button v-if="puedeEliminarTarea(tarea) && !tarea.tareaProyectoId" class="btn-icon btn-delete" @click="handleEliminarTarea(tarea.id)" title="Eliminar tarea" aria-label="Eliminar tarea">
                    <i class="fas fa-trash"></i>
                  </button>
                </div>
              </td>
            </tr>
            </template>
            <tr v-if="!cargando && paginatedFilas.length === 0">
              <td :colspan="workmeterActivo ? 9 : 8" class="text-center py-4">
                <div class="empty-state">
                  <i class="fas fa-search fa-3x text-muted"></i>
                  <p class="mt-3">{{ hayTareasDeTabla ? 'No se encontraron tareas que coincidan con los filtros' : 'No hay tareas. ¡Crea una nueva!' }}</p>
                </div>
              </td>
            </tr>
          </tbody>
        </table>

        <!-- Vista Calendario -->
        <TareasCalendarioView
          v-if="vistaActual === 'calendario'"
          :tareas="tareas"
          @ver-detalle="handleVerDetalle"
          @nueva-tarea="crearTareaEnFecha"
        />
      </div>
      </template>

      <!-- Paginación -->
      <div v-if="vistaActual === 'tabla'" class="pagination-controls">
        <div class="records-per-page">
          <label for="recordsPerPage">Registros por página:</label>
          <select v-model.number="tareasPorPagina" id="recordsPerPage" class="form-control">
            <option value="10">10</option>
            <option value="25">25</option>
            <option value="50">50</option>
            <option value="100">100</option>
          </select>
        </div>
        <div class="pagination-info">
          Mostrando {{ filasTabla.length ? paginationStart : 0 }} - {{ paginationEnd }} de {{ filasTabla.length }} registros
        </div>
        <div class="pagination-buttons">
          <button 
            class="btn btn-outline" 
            :disabled="paginaActual === 1"
            @click="paginaActual = 1"
            title="Primera página"
          >
            <i class="fas fa-angle-double-left"></i>
          </button>
          <button 
            class="btn btn-outline" 
            :disabled="paginaActual === 1"
            @click="paginaActual--"
            title="Página anterior"
          >
            <i class="fas fa-chevron-left"></i>
          </button>
          <span class="page-info">Página {{ paginaActual }} de {{ totalPages || 1 }}</span>
          <button 
            class="btn btn-outline" 
            :disabled="paginaActual >= totalPages"
            @click="paginaActual++"
            title="Página siguiente"
          >
            <i class="fas fa-chevron-right"></i>
          </button>
          <button 
            class="btn btn-outline" 
            :disabled="paginaActual >= totalPages"
            @click="paginaActual = totalPages"
            title="Última página"
          >
            <i class="fas fa-angle-double-right"></i>
          </button>
        </div>
      </div>
    </div>

    <!-- Modal de detalle de tarea -->
    <TareaDetalleModal
      v-if="mostrarModalDetalle"
      :value="mostrarModalDetalle"
      :tarea="tareaDetalle"
      :estados="estados"
      :cambio-estado="false"
      :guardando="cambiandoEstadoTarea"
      :puede-eliminar="puedeEliminarEnDetalle"
      @actualizar="handleActualizarTarea"
      @eliminar="handleEliminarDesdeDetalle"
      @cambiar-estado="handleCambiarEstado"
      @completar-con-comentario="handleCompletarConComentario"
      @cerrar="cerrarModalDetalle"
    />

    <!-- Cambio de estado y completar desde la tabla: superposición bajo el botón, sin mover filas -->
    <Teleport to="body">
      <div v-if="popover && tareaPopover" class="popover-tarea-fondo" @click="cerrarPopover"></div>
      <div v-if="popover && tareaPopover" ref="popover" class="popover-tarea" role="dialog" tabindex="-1"
           :aria-label="{ estado: 'Cambiar estado de la tarea', reabrir: 'Reabrir tarea', completar: 'Completar tarea' }[popover.tipo]"
           :style="popover.estilo" @click.stop @keydown.esc.stop="cerrarPopover">
        <template v-if="popover.tipo === 'estado'">
          <h4 class="popover-tarea__titulo">Cambiar estado a</h4>
          <div class="popover-tarea__opciones" role="radiogroup" aria-label="Nuevo estado">
            <label v-for="e in opcionesEstado(tareaPopover)" :key="e.id" class="popover-tarea__opcion"
                   :class="{ 'popover-tarea__opcion--sel': popover.estadoId === e.id }">
              <input type="radio" class="sr-only" name="estado-popover" :value="e.id" v-model="popover.estadoId">
              <span class="popover-tarea__punto" :style="{ backgroundColor: e.colorHex || '#9ca3af' }"></span>
              {{ formatearEstadoNombre(e.nombre) }}
            </label>
          </div>
          <label class="popover-tarea__etiqueta" for="popover-tarea-texto">
            {{ estadoPopoverEsBloqueo ? 'Motivo del bloqueo' : 'Comentario del cambio' }} <span class="requerido">*</span>
          </label>
        </template>
        <template v-else-if="popover.tipo === 'reabrir'">
          <h4 class="popover-tarea__titulo">Reabrir tarea</h4>
          <p class="popover-tarea__tarea">{{ tareaPopover.titulo }}</p>
          <label class="popover-tarea__etiqueta" for="popover-tarea-texto">Motivo de la reapertura <span class="requerido">*</span></label>
        </template>
        <template v-else>
          <h4 class="popover-tarea__titulo">Completar tarea</h4>
          <p class="popover-tarea__tarea">{{ tareaPopover.titulo }}</p>
          <p v-if="tareaEnCurso(tareaPopover)" class="popover-tarea__aviso">
            <i class="fas fa-stopwatch" aria-hidden="true"></i> El cronómetro se parará al completarla
          </p>
          <label class="popover-tarea__etiqueta" for="popover-tarea-texto">Resultado de la tarea <span class="requerido">*</span></label>
        </template>
        <textarea id="popover-tarea-texto" v-model="popover.texto" class="popover-tarea__texto" rows="3"
                  :maxlength="popover.tipo === 'estado' && estadoPopoverEsBloqueo ? 255 : null"
                  :placeholder="popover.tipo === 'completar' ? 'Resultado de la tarea...' : (popover.tipo === 'reabrir' ? 'Explica por qué se reabre...' : (estadoPopoverEsBloqueo ? 'Explica por qué se bloquea la tarea...' : 'Describe brevemente el cambio...'))"></textarea>
        <div class="popover-tarea__pie">
          <button type="button" class="btn btn-secondary" @click="cerrarPopover">Cancelar</button>
          <button type="button" class="btn btn-primary" :disabled="!puedeEnviarPopover || cambiandoEstadoTarea" @click="confirmarPopover">
            <i v-if="cambiandoEstadoTarea" class="fas fa-spinner fa-spin"></i>
            {{ { completar: 'Completar', reabrir: 'Reabrir' }[popover.tipo] || 'Aplicar' }}
          </button>
        </div>
      </div>
    </Teleport>

    <!-- Modal de creación/edición de tarea -->
    <TareaModalCorporativo
      :value="mostrarModalCrearTarea"
      @update:value="mostrarModalCrearTarea = $event"
      :tarea="tareaEnEdicion"
      :estados="estados"
      :usuarios="usuarios"
      :categorias="categorias"
      :guardando="guardandoTarea"
      @guardar="handleGuardarTarea"
      @cerrar="cerrarModal"
    />

    <!-- Notificaciones -->
    <div v-if="snackbar.show" class="snackbar" :class="snackbar.color" role="status">
      <div class="snackbar-content">
        <i :class="getSnackbarIcon(snackbar.color)"></i>
        <span>{{ snackbar.message }}</span>
      </div>
      <button type="button" @click="snackbar.show = false" class="snackbar-close" aria-label="Cerrar aviso">
        <i class="fas fa-times"></i>
      </button>
    </div>
  </div>
</template>

<script>
import { ordenTabla } from '@/mixins/ordenTabla';
import { compararValores } from '@/utils/orden'
import { tareasApi } from '@/services/tareasApi'
import TareaDetalleModal from './TareaDetalleModal.vue'
import EstadisticasTareasComponent from './EstadisticasTareasComponent.vue'
import TareaModalCorporativo from './TareaModalCorporativo.vue'
import TareasCalendarioView from './TareasCalendarioView.vue'
import TrabajoContinuoView from './TrabajoContinuoView.vue'
import { formatearDuracion, inicioDeMes } from '@/utils/tiempoTareas'
import Spinner from '@/components/SpinnerComponent.vue'
import { cargarExcelJS, descargarLibroExcel } from '@/utils/excel'
import { fechaLocalISO, fechaES } from '@/utils/fechas'
import { iconoEstadoTarea, nombreEstado, textoPrioridad } from '@/utils/tareas'
import { colorTextoSobre } from '@/utils/colores'
import { WORKMETER_ACTIVO } from '@/config/workmeter'

const REFRESCO_WORKMETER_MS = 15000

export default {
  name: 'TareasComponent',
  mixins: [ordenTabla],
  components: {
    TareaDetalleModal,
    EstadisticasTareasComponent,
    TareaModalCorporativo,
    TareasCalendarioView,
    TrabajoContinuoView,
    Spinner
  },
  data() {
    return {
      tareas: [],
      tareasFiltradas: [],
      gruposAbiertos: {}, // clave de la fila de trabajo general → desplegada
      estados: [],
      usuarios: [],
      categorias: [],
      cargando: false,
      mostrarCompletadas: false,
      
      // Modales
      mostrarModalCrearTarea: false,
      mostrarModalDetalle: false,
      tareaEnEdicion: null,
      tareaDetalle: null,
      // Tarea de la URL que se está pidiendo al servidor (el watch y mounted la piden a la vez)
      detalleEnCamino: null,
      
      // Filtros por columna
      columnFilters: {
        titulo: '',
        categoria: '',
        estado: '',
        prioridad: '',
        cliente: '',
        usuario: '',
        fecha: ''
      },
      
      // Debounce para filtros
      filtroDebounceTimer: null,
      
      // Ordenamiento
      sortKey: null,
      sortOrder: null,
      
      // Paginación
      paginaActual: 1,
      tareasPorPagina: 10,

      // Cronómetro de la columna Tiempo: la duración que manda el servidor es la de ese instante;
      // lo que corre desde entonces se suma en pantalla (ahoraMs se actualiza cada segundo solo si hay tareas en curso)
      tareasRecibidasEn: Date.now(),
      ahoraMs: Date.now(),
      temporizadorTiempo: null,
      temporizadorRefresco: null,
      refrescandoFondo: false,
      // Columna Tiempo y botón de cronómetro (Workmeter): solo en local, ver src/config/workmeter.js
      workmeterActivo: WORKMETER_ACTIVO,
      
      // Snackbar
      snackbar: {
        show: false,
        message: '',
        color: 'success'
      },

      // Vistas
      vistaActual: this.$route.query.vista === 'calendario' ? 'calendario'
        : (this.$route.query.vista === 'continuo' && WORKMETER_ACTIVO ? 'continuo' : 'tabla'),

      // Estado de guardado
      guardandoTarea: false,
      cambiandoEstadoTarea: false, // Cambio de estado/completado en curso (evita el doble clic)
      // Superposición de la tabla: { tipo: 'estado'|'completar', tareaId, estadoId, texto, estilo }
      popover: null,

      // Evita doble carga inicial cuando el watcher inmediato y mounted() coinciden
      promesaInicializacionEnCurso: null
    }
  },
  computed: {
    // Tarea de la superposición abierta (se busca por id: la lista se recarga y sus objetos cambian)
    tareaPopover() {
      return this.popover ? this.tareas.find(t => t.id === this.popover.tareaId) || null : null
    },
    estadoPopoverEsBloqueo() {
      const e = this.popover && this.estados.find(x => x.id === this.popover.estadoId)
      return !!(e && e.estadoBloqueo)
    },
    puedeEnviarPopover() {
      const p = this.popover
      if (!p || !p.texto.trim()) return false
      return p.tipo !== 'estado' || !!p.estadoId
    },
    estadoReapertura() {
      return this.estados.find(e => !e.estadoFinal && !e.estadoBloqueo && !e.cuentaTiempo) || null
    },
    esAdmin() {
      const usuario = JSON.parse(localStorage.getItem('usuario') || '{}')
      return usuario && usuario.nivelAcceso === 1
    },

    // Trabajo sin fin: tiene su propia pestaña y no sale en la tabla de tareas
    filasContinuas() {
      return this.tareas.filter(t => this.esTrabajoContinuo(t)).map(t => ({
        id: t.id,
        tarea: t,
        cliente: t.clienteRelacionadoNombre || t.clientePotencialNombre || '',
        tipoClave: `${t.categoriaId}:${t.subcategoriaId}`,
        tipo: t.subcategoriaNombre || 'Sin tipo',
        categoria: t.categoriaNombre || '',
        interna: !!t.actividadInterna,
        segundos: this.segundosTarea(t),
        segundosMes: this.segundosMesTarea(t),
        enCurso: this.tareaEnCurso(t),
        bloqueada: this.estados.some(e => e.id === t.estadoId && e.estadoBloqueo)
      }))
    },

    hayTareasDeTabla() {
      return this.tareas.some(t => !this.esTrabajoContinuo(t))
    },

    // El trabajo continuo no tiene papelera en su lista: se elimina desde el detalle
    puedeEliminarEnDetalle() {
      const t = this.tareaDetalle
      return !!t && this.esTrabajoContinuo(t) && !t.tareaProyectoId && this.puedeEliminarTarea(t)
    },

    sortedTareas() {
      if (!this.sortKey || !this.sortOrder) return this.tareasFiltradas
      
      const signo = this.sortOrder === 'asc' ? 1 : -1
      return [...this.tareasFiltradas]
        .sort((a, b) => compararValores(a[this.sortKey], b[this.sortKey]) * signo)
    },
    
    // El trabajo general (llamadas, incidencias, dudas…) tiene una tarea por cliente. Se junta en una sola fila por persona,
    // categoría y subcategoría, que se despliega para ver los clientes. Un grupo de una sola tarea se ve como una tarea normal.
    filasTabla() {
      const filas = []
      const grupos = new Map()
      for (const t of this.sortedTareas) {
        if (t.tipoSubcategoria === 'GENERAL' && t.subcategoriaId && !t.fijada) {
          const clave = `g${t.usuarioAsignadoId}:${t.categoriaId}:${t.subcategoriaId}`
          let fila = grupos.get(clave)
          if (!fila) {
            fila = { clave, grupo: true, tareas: [] }
            grupos.set(clave, fila)
            filas.push(fila)
          }
          fila.tareas.push(t)
        } else {
          filas.push({ clave: `t${t.id}`, grupo: false, tareas: [t] })
        }
      }
      return filas.map(f => (f.grupo && f.tareas.length < 2 ? { clave: `t${f.tareas[0].id}`, grupo: false, tareas: f.tareas } : f))
    },

    paginatedFilas() {
      const start = (this.paginaActual - 1) * this.tareasPorPagina
      return this.filasTabla.slice(start, start + this.tareasPorPagina)
    },

    // Las tareas que se ven ahora en la tabla (las de un grupo plegado no)
    paginatedTareas() {
      return this.paginatedFilas.flatMap(f => this.filaVisibles(f))
    },

    totalPages() {
      return Math.ceil(this.filasTabla.length / this.tareasPorPagina)
    },

    paginationStart() {
      return (this.paginaActual - 1) * this.tareasPorPagina + 1
    },

    paginationEnd() {
      const end = this.paginaActual * this.tareasPorPagina
      return end > this.filasTabla.length ? this.filasTabla.length : end
    }
  },
  watch: {
    tareas() {
      this.tareasRecibidasEn = Date.now()
      this.ahoraMs = this.tareasRecibidasEn
    },
    mostrarCompletadas() {
      this.paginaActual = 1
      this.aplicarFiltros()
    },
    totalPages(newVal) {
      // Tras un refresco (guardar/editar/eliminar), si la página actual queda
      // fuera de rango llevamos al usuario a la última página válida en vez
      // de dejarlo viendo una página vacía.
      if (newVal > 0 && this.paginaActual > newVal) {
        this.paginaActual = newVal
      }
    },
    '$route.query.abrirDetalle': {
      immediate: true,
      async handler(tareaId) {
        if (!tareaId) return
        // Esperar a que las tareas estén cargadas
        if (this.tareas.length === 0) {
          await this.inicializar()
        }
        await this.abrirDetalleDesdeRuta(tareaId)
      }
    }
  },
  beforeUnmount() {
    if (this.filtroDebounceTimer) clearTimeout(this.filtroDebounceTimer)
    clearTimeout(this.temporizadorMensaje)
    clearInterval(this.temporizadorTiempo)
    clearInterval(this.temporizadorRefresco)
    document.removeEventListener('visibilitychange', this.refrescarEnSegundoPlano)
  },
  async mounted() {
    // Workmeter: los cambios hechos desde la app de escritorio (iniciar, pausar, finalizar) se ven aquí sin recargar
    if (this.workmeterActivo) {
      this.temporizadorRefresco = setInterval(this.refrescarEnSegundoPlano, REFRESCO_WORKMETER_MS)
      document.addEventListener('visibilitychange', this.refrescarEnSegundoPlano)
    }
    this.temporizadorTiempo = setInterval(() => {
      if (!this.workmeterActivo) return
      const enPantalla = this.vistaActual === 'continuo' ? this.tareas : this.paginatedFilas.flatMap(f => f.tareas)
      if (enPantalla.some(t => this.tareaEnCurso(t))) this.ahoraMs = Date.now()
    }, 1000)
    await this.inicializar()
    // Abrir detalle si viene en query params (por si el watch no lo pilló antes de cargar)
    const tareaId = this.$route.query.abrirDetalle
    if (tareaId && !this.mostrarModalDetalle) {
      await this.abrirDetalleDesdeRuta(tareaId)
    }
  },
  methods: {
    colorTextoSobre,

    // ---- Tiempo de las tareas (Workmeter): solo cuenta el tiempo con el cronómetro en marcha ----
    // El backend manda la suma de los tramos de cronómetro (tiempoCronometroSegundos) y si hay uno corriendo (cronometroActivo).
    tareaEnCurso(tarea) {
      return !!tarea.cronometroActivo
    },

    // Con el Workmeter, el trabajo general sin completar se ve en «Trabajo continuo»
    esTrabajoContinuo(tarea) {
      return this.workmeterActivo && tarea.tipoSubcategoria === 'GENERAL' && !!tarea.subcategoriaId && !tarea.estadoFinal
    },

    // ---- Filas de trabajo general: una por tipo, desplegable por cliente ----
    // Si se está buscando por título o cliente se muestran abiertas: quien busca quiere ver la coincidencia
    grupoAbierto(fila) {
      return !!this.gruposAbiertos[fila.clave] || !!(this.columnFilters.titulo || this.columnFilters.cliente)
    },

    alternarGrupo(fila) {
      this.gruposAbiertos = { ...this.gruposAbiertos, [fila.clave]: !this.gruposAbiertos[fila.clave] }
    },

    filaVisibles(fila) {
      return !fila.grupo || this.grupoAbierto(fila) ? fila.tareas : []
    },

    segundosGrupo(fila) {
      return fila.tareas.reduce((suma, t) => suma + this.segundosTarea(t), 0)
    },

    grupoEnCurso(fila) {
      return fila.tareas.some(t => this.tareaEnCurso(t))
    },

    nombresClientes(fila) {
      return fila.tareas.map(t => t.clienteRelacionadoNombre || t.clientePotencialNombre || 'Sin cliente').join(', ')
    },

    segundosTarea(tarea) {
      const base = tarea.tiempoCronometroSegundos || 0
      if (!this.tareaEnCurso(tarea)) return base
      return base + Math.max(0, (this.ahoraMs - this.tareasRecibidasEn) / 1000)
    },

    // De ese tiempo, el del mes en curso. Si el mes ha cambiado desde que llegaron los datos, solo cuenta lo corrido en el nuevo.
    segundosMesTarea(tarea) {
      const inicio = inicioDeMes(this.ahoraMs)
      const base = inicioDeMes(this.tareasRecibidasEn) === inicio ? tarea.tiempoCronometroMesSegundos || 0 : 0
      if (!this.tareaEnCurso(tarea)) return base
      return base + Math.max(0, (this.ahoraMs - Math.max(this.tareasRecibidasEn, inicio)) / 1000)
    },

    formatearTiempo(segundos) {
      return formatearDuracion(segundos)
    },

    // El cronómetro solo lo maneja quien tiene la tarea asignada (el backend no deja controlar el de otro)
    puedeCronometrar(tarea) {
      if (tarea.estadoFinal) return false
      const usuario = JSON.parse(localStorage.getItem('usuario') || '{}')
      return !!usuario && tarea.usuarioAsignadoId === usuario.id
    },

    // Texto bajo el tiempo: en curso, en pausa o sin empezar (nada en las completadas)
    situacionTiempo(tarea) {
      if (this.tareaEnCurso(tarea)) return 'en curso'
      if (tarea.estadoFinal) return ''
      return (tarea.tiempoCronometroSegundos || 0) > 0 ? 'en pausa' : 'sin empezar'
    },

    // ---- Estado y completar desde la tabla ----
    // Con el cronómetro, «En progreso» lo pone el Play: solo quedan bloquear y volver a pendiente
    opcionesEstado(tarea) {
      if (tarea.estadoFinal || tarea.tareaProyectoId) return []
      const posibles = this.estados.filter(e => !e.estadoFinal && e.id !== tarea.estadoId)
      if (this.workmeterActivo && this.puedeCronometrar(tarea)) return posibles.filter(e => !e.cuentaTiempo)
      return posibles
    },

    // El trabajo general (llamadas, incidencias de telemedida…) perdura: no se completa, solo se le imputa tiempo
    puedeCompletarRapido(tarea) {
      return !tarea.estadoFinal && !tarea.tareaProyectoId && tarea.tipoSubcategoria !== 'GENERAL'
        && this.estados.some(e => e.estadoFinal === true)
    },

    // Reabrir una completada: vuelve al primer estado normal (el que no cuenta tiempo ni bloquea, «Pendiente»)
    puedeReabrir(tarea) {
      return !!tarea.estadoFinal && !tarea.tareaProyectoId && !!this.estadoReapertura
    },

    popoverAbiertoEn(tipo, tarea) {
      return !!this.popover && this.popover.tipo === tipo && this.popover.tareaId === tarea.id
    },

    abrirPopover(evento, tipo, tarea) {
      if (this.cambiandoEstadoTarea) return
      if (this.popoverAbiertoEn(tipo, tarea)) { this.cerrarPopover(); return }
      const r = evento.currentTarget.getBoundingClientRect()
      const ancho = tipo === 'estado' ? 300 : 320
      // «Completar» queda a la derecha de la fila: la superposición se alinea con su borde derecho
      const izquierda = Math.max(8, Math.min(tipo !== 'estado' ? r.right - ancho : r.left, window.innerWidth - ancho - 8))
      // Si abajo no cabe, se abre hacia arriba
      const abajoCabe = r.bottom + 320 < window.innerHeight
      this.popover = {
        tipo,
        tareaId: tarea.id,
        estadoId: null,
        texto: '',
        estilo: {
          width: `${ancho}px`,
          left: `${izquierda}px`,
          ...(abajoCabe ? { top: `${r.bottom + 6}px` } : { bottom: `${window.innerHeight - r.top + 6}px` })
        }
      }
      this.$nextTick(() => this.$refs.popover?.focus())
    },

    cerrarPopover() {
      this.popover = null
    },

    async confirmarPopover() {
      const p = this.popover
      const tarea = this.tareaPopover
      if (!p || !tarea || !this.puedeEnviarPopover || this.cambiandoEstadoTarea) return
      const texto = p.texto.trim()
      let hecho
      if (p.tipo === 'estado') {
        hecho = await this.handleCambiarEstado(tarea.id, p.estadoId, this.estadoPopoverEsBloqueo ? texto : null, texto)
      } else if (p.tipo === 'reabrir') {
        if (!this.estadoReapertura) return
        hecho = await this.handleCambiarEstado(tarea.id, this.estadoReapertura.id, null, texto)
      } else {
        const final = this.estados.find(e => e.estadoFinal === true)
        if (!final) {
          this.mostrarMensaje('No se encontró el estado de finalización. Recarga la página.', 'error')
          return
        }
        hecho = await this.handleCompletarConComentario({ tareaId: tarea.id, estadoId: final.id, comentario: { contenido: texto } })
      }
      // Si falló se queda abierta, con el texto escrito, para reintentar
      if (hecho) this.cerrarPopover()
    },

    /**
     * Abre el detalle de la tarea indicada en la URL (?abrirDetalle=ID, desde la campana
     * o el aviso de «vence hoy»). Si no está en la lista del usuario (p. ej. le han
     * mencionado en la tarea de otro), se pide aparte.
     */
    async abrirDetalleDesdeRuta(tareaId) {
      // Solo un número de tarea: el valor llega de la URL y va dentro de la ruta de la API
      if (!tareaId || !/^\d+$/.test(String(tareaId))) return
      let tarea = this.tareas.find(t => String(t.id) === String(tareaId))
      if (!tarea) {
        if (this.detalleEnCamino === String(tareaId)) return
        this.detalleEnCamino = String(tareaId)
        try {
          tarea = await tareasApi.obtenerTareaPorId(tareaId)
        } catch (error) {
          console.warn('No se pudo abrir la tarea de la notificación:', error)
          // Se avisa (antes no pasaba nada) y se quita de la URL, como al cerrar el detalle.
          // Una tarea que no existe llega como 400 («Tarea no encontrada») o 404
          this.mostrarMensaje([400, 404].includes(error?.response?.status)
            ? 'La tarea ya no existe: puede que se haya eliminado'
            : 'No se pudo abrir la tarea', 'warning')
          if (String(this.$route.query.abrirDetalle) === String(tareaId)) {
            const query = { ...this.$route.query }
            delete query.abrirDetalle
            this.$router.replace({ query }).catch(() => {})
          }
          return
        } finally {
          this.detalleEnCamino = null
        }
        // Si mientras llegaba se ha navegado a otra cosa, no se abre
        if (String(this.$route.query.abrirDetalle) !== String(tareaId)) return
      }
      if (tarea) {
        this.tareaDetalle = { ...tarea }
        this.mostrarModalDetalle = true
      }
    },

    /**
     * Verifica si el usuario actual puede editar una tarea.
     * Las tareas creadas por un administrador (nivel 1) solo pueden ser editadas por administradores.
     * @param {Object} tarea - La tarea a verificar
     * @returns {Boolean} - true si puede editar, false si no
     */
    puedeEditarTarea(tarea) {
      if (!tarea) return false
      // Una completada no se edita (ni un administrador): para cambiarla se reabre
      if (tarea.estadoFinal) return false

      // Si el usuario actual es admin, puede editar cualquier tarea
      if (this.esAdmin) return true
      
      // Si la tarea fue creada por un admin (nivel 1), solo admin puede editarla
      if (tarea.nivelAccesoCreador === 1) return false
      
      // En cualquier otro caso, puede editar
      return true
    },
    
    /**
     * Verifica si el usuario actual puede eliminar una tarea.
     * Solo los administradores pueden eliminar tareas creadas por administradores.
     * @param {Object} tarea - La tarea a verificar
     * @returns {Boolean} - true si puede eliminar, false si no
     */
    puedeEliminarTarea(tarea) {
      if (!tarea) return false
      // Una completada es el registro de lo que se hizo: no se elimina (ni un administrador)
      if (tarea.estadoFinal) return false

      // Si el usuario actual es admin, puede eliminar cualquier tarea
      if (this.esAdmin) return true

      // Una repetitiva compartida es de todos: solo la elimina un administrador
      if (this.esTrabajoContinuo(tarea) && !tarea.usuarioAsignadoId) return false
      
      // Si la tarea fue creada por un admin (nivel 1), solo admin puede eliminarla
      if (tarea.nivelAccesoCreador === 1) return false
      
      // En cualquier otro caso, puede eliminar
      return true
    },
    
    abrirModalCrearTarea() {
      this.tareaEnEdicion = null // Asegurar que no hay tarea en edición
      this.mostrarModalCrearTarea = true
    },

    async inicializar() {
      if (this.promesaInicializacionEnCurso) {
        return this.promesaInicializacionEnCurso
      }
      this.promesaInicializacionEnCurso = this._inicializarInterno()
      try {
        return await this.promesaInicializacionEnCurso
      } finally {
        this.promesaInicializacionEnCurso = null
      }
    },

    async _inicializarInterno() {
      try {
        this.cargando = true
        
        // Verificar si el módulo está activo
        const moduloActivo = await tareasApi.verificarModuloActivo()
        if (!moduloActivo) {
          this.mostrarMensaje('El módulo de tareas no está activo', 'warning')
          return
        }
        
        // Cargar datos en paralelo para mejor rendimiento
        const [tareasData, estadosData, usuariosData, categoriasData] = await Promise.all([
          this.fetchTareas(),
          tareasApi.obtenerEstados(),
          this.fetchUsuarios(),
          tareasApi.obtenerCategorias?.() || Promise.resolve([])
        ])
        
        this.tareas = tareasData
        this.estados = estadosData
        this.usuarios = usuariosData
        this.categorias = categoriasData
        
        this.aplicarFiltros()
        
        // Cargar estadísticas en segundo plano (no bloqueante)
        this.$nextTick(() => {
          if (this.$refs.estadisticas) {
            this.$refs.estadisticas.cargarEstadisticasConDatos(this.tareas)
          }
        })
      } catch (error) {
        console.error('Error inicializando:', error)
        this.mostrarMensaje('Error al cargar los datos', 'error')
      } finally {
        this.cargando = false
      }
    },
    
    async fetchTareas() {
      const usuario = JSON.parse(localStorage.getItem('usuario') || '{}')
      if (usuario && usuario.nivelAcceso === 1) {
        return await tareasApi.obtenerTodasLasTareas()
      } else {
        if (!usuario.id) {
          throw new Error('No se encontró el usuario logueado')
        }
        return await tareasApi.obtenerTareasPorUsuario(parseInt(usuario.id))
      }
    },
    
    async fetchUsuarios() {
      try {
        const data = await tareasApi.obtenerUsuarios()
        if (data) {
          return data
        }
      } catch (error) {
        console.error('Error cargando usuarios:', error)
      }
      const usuario = JSON.parse(localStorage.getItem('usuario') || '{}')
      if (usuario.id && usuario.nombre) {
        return [{ id: parseInt(usuario.id), nombre: usuario.nombre }]
      }
      return []
    },
    
    // Recarga la lista sin spinner ni avisos. No hace nada si la pestaña está oculta o si hay algo en marcha
    // (carga, guardado, cambio de estado, un modal abierto) para no pisar lo que el usuario está haciendo.
    async refrescarEnSegundoPlano() {
      if (!this.workmeterActivo || document.hidden || this.cargando || this.guardandoTarea || this.cambiandoEstadoTarea
        || this.mostrarModalCrearTarea || this.mostrarModalDetalle || this.tareaEnEdicion || this.popover || this.refrescandoFondo) return
      this.refrescandoFondo = true
      try {
        this.tareas = await this.fetchTareas()
        this.aplicarFiltros()
        if (this.$refs.estadisticas) this.$refs.estadisticas.cargarEstadisticasConDatos(this.tareas)
      } catch (error) {
        console.error('Error refrescando tareas en segundo plano:', error)
      } finally {
        this.refrescandoFondo = false
      }
    },

    async cargarTareas() {
      try {
        this.cargando = true
        this.tareas = await this.fetchTareas()
        this.aplicarFiltros()
        
        // Actualizar estadísticas con los datos ya cargados (sin llamada adicional al servidor)
        if (this.$refs.estadisticas) {
          this.$refs.estadisticas.cargarEstadisticasConDatos(this.tareas)
        }
      } catch (error) {
        console.error('Error cargando tareas:', error)
        this.mostrarMensaje('Error al cargar las tareas', 'error')
      } finally {
        this.cargando = false
      }
    },
    
    // Aplicar filtros con debounce para mejor rendimiento (llamado desde @input)
    aplicarFiltrosDebounced() {
      // Limpiar timer anterior
      if (this.filtroDebounceTimer) {
        clearTimeout(this.filtroDebounceTimer)
      }
      // Ejecutar filtros después de 150ms sin escribir
      this.filtroDebounceTimer = setTimeout(() => {
        this.paginaActual = 1
        this.aplicarFiltrosInmediato()
      }, 150)
    },
    
    // Aplicar filtros inmediatamente (sin debounce)
    aplicarFiltros() {
      this.aplicarFiltrosInmediato()
    },
    
    aplicarFiltrosInmediato() {
      let resultado = this.tareas
      
      // Solo filtrar si hay filtros activos
      const hayFiltros = this.columnFilters.titulo || 
                         this.columnFilters.categoria || 
                         this.columnFilters.estado || 
                         this.columnFilters.prioridad || 
                         this.columnFilters.cliente || 
                         this.columnFilters.usuario || 
                         this.columnFilters.fecha

      if (hayFiltros) {
        resultado = resultado.filter(t => {
          // Filtrar título
          if (this.columnFilters.titulo) {
            if (!t.titulo?.toLowerCase().includes(this.columnFilters.titulo.toLowerCase())) return false
          }
          
          // Filtrar categoría
          if (this.columnFilters.categoria) {
            if (!t.categoriaNombre?.toLowerCase().includes(this.columnFilters.categoria.toLowerCase())) return false
          }
          
          // Filtrar estado
          if (this.columnFilters.estado) {
            if (!t.estadoNombre?.toLowerCase().includes(this.columnFilters.estado.toLowerCase())) return false
          }
          
          // Filtrar prioridad
          if (this.columnFilters.prioridad) {
            if (!this.getPrioridadTexto(t.prioridad).toLowerCase().includes(this.columnFilters.prioridad.toLowerCase())) return false
          }
          
          // Filtrar cliente
          if (this.columnFilters.cliente) {
            const nombreCliente = [t.clienteRelacionadoNombre || t.clientePotencialNombre, t.clientePotencialCif].filter(Boolean).join(' ').toLowerCase()
            if (!nombreCliente.includes(this.columnFilters.cliente.toLowerCase())) return false
          }
          
          // Filtrar usuario
          if (this.columnFilters.usuario) {
            if (!t.usuarioAsignadoNombre?.toLowerCase().includes(this.columnFilters.usuario.toLowerCase())) return false
          }
          
          // Filtrar fecha
          if (this.columnFilters.fecha) {
            const fecha = this.formatearFecha(t.fechaVencimiento).toLowerCase()
            if (!fecha.includes(this.columnFilters.fecha.toLowerCase())) return false
          }
          
          return true
        })
      }
      
      // Filtrar completadas según la selección
      if (this.mostrarCompletadas) {
        resultado = resultado.filter(t => t.estadoNombre?.toLowerCase() === 'completada')
      } else {
        resultado = resultado.filter(t => t.estadoNombre?.toLowerCase() !== 'completada' && !this.esTrabajoContinuo(t))
      }
      
      // Ordenar: tareas fijadas primero
      if (resultado.some(t => t.fijada)) {
        resultado = [...resultado].sort((a, b) => (b.fijada ? 1 : 0) - (a.fijada ? 1 : 0))
      }
      
      this.tareasFiltradas = resultado
    },
    
    // Lo que se exporta es lo de la pestaña que se está viendo, en su orden
    tareasAExportar() {
      return this.vistaActual === 'continuo' ? this.$refs.continuo.filasOrdenadas.map(f => f.tarea) : this.sortedTareas
    },

    async exportarExcel() {
      try {
        const ExcelJS = await cargarExcelJS()
        const workbook = new ExcelJS.Workbook()
        const worksheet = workbook.addWorksheet('Tareas')
        
        // Configurar columnas con anchos
        worksheet.columns = [
          { header: 'Título', key: 'titulo', width: 30 },
          { header: 'Categoría', key: 'categoria', width: 15 },
          { header: 'Estado', key: 'estado', width: 15 },
          { header: 'Prioridad', key: 'prioridad', width: 12 },
          { header: 'Cliente', key: 'cliente', width: 25 },
          { header: 'Asignado a', key: 'asignado', width: 20 },
          { header: 'Vencimiento', key: 'vencimiento', width: 15 },
          { header: 'Estado Final', key: 'estadoFinal', width: 12 }
        ]
        // El trabajo continuo se sigue por meses: su exportación lleva el tiempo del mes y el acumulado
        const conTiempo = this.vistaActual === 'continuo'
        if (conTiempo) {
          // Sin «Asignado a»: el trabajo continuo no es de nadie en particular
          worksheet.columns = [...worksheet.columns.filter(c => c.key !== 'asignado').map(c => ({ header: c.header, key: c.key, width: c.width })),
            { header: 'Este mes', key: 'tiempoMes', width: 16 },
            { header: 'Acumulado', key: 'tiempoTotal', width: 16 }]
        }
        
        // Añadir datos, en el orden en que se ven en pantalla
        this.tareasAExportar().forEach(tarea => {
          worksheet.addRow({
            titulo: tarea.titulo,
            categoria: tarea.categoriaNombre || '-',
            estado: tarea.estadoNombre,
            prioridad: this.getPrioridadTexto(tarea.prioridad),
            cliente: tarea.clienteRelacionadoNombre || tarea.clientePotencialNombre || '-',
            asignado: tarea.usuarioAsignadoNombre || '-',
            vencimiento: this.formatearFecha(tarea.fechaVencimiento) || '-',
            estadoFinal: tarea.estadoFinal ? 'Completada' : 'Activa',
            ...(conTiempo && {
              tiempoMes: this.formatearTiempo(this.segundosMesTarea(tarea)),
              tiempoTotal: this.formatearTiempo(this.segundosTarea(tarea))
            })
          })
        })
        
        // Estilizar encabezados
        worksheet.getRow(1).font = { bold: true }
        worksheet.getRow(1).fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFE0E0E0' }
        }
        
        await descargarLibroExcel(workbook, `Tareas_${fechaLocalISO()}.xlsx`)

        this.mostrarMensaje('Archivo exportado exitosamente', 'success')
      } catch (error) {
        console.error('Error exportando a Excel:', error)
        this.mostrarMensaje('Error al exportar', 'error')
      }
    },
    
    async handleGuardarTarea(tarea, archivos = []) {
      this.guardandoTarea = true
      // Si fallan los adjuntos, ese aviso es el que se queda (antes lo tapaba el de éxito)
      let avisoAdjuntos = null
      try {
        if (tarea.id) {
          await tareasApi.actualizarTarea(tarea.id, tarea)

          // En edición también permitir adjuntar nuevos archivos directos
          if (archivos && archivos.length > 0) {
            try {
              await tareasApi.subirAdjuntosTarea(tarea.id, archivos)
            } catch (e) {
              console.error('Error subiendo adjuntos en edición:', e)
              avisoAdjuntos = 'Tarea actualizada, pero hubo un error al subir algunos adjuntos'
            }
          }

          if (avisoAdjuntos) this.mostrarMensaje(avisoAdjuntos, 'warning')
          else this.mostrarMensaje('Tarea actualizada correctamente', 'success')
        } else {
          const nueva = await tareasApi.crearTarea(tarea)
          
          // Subir adjuntos directos si los hay
          if (archivos && archivos.length > 0) {
            try {
              await tareasApi.subirAdjuntosTarea(nueva.id, archivos)
            } catch (e) {
              console.error('Error subiendo adjuntos:', e)
              avisoAdjuntos = 'Tarea creada, pero hubo un error al subir algunos adjuntos'
            }
          }

          if (avisoAdjuntos) this.mostrarMensaje(avisoAdjuntos, 'warning')
          else this.mostrarMensaje('Tarea creada correctamente', 'success')

          // Si llegaron comentarios desde el modal, crearlos
          if (tarea.comentarios && Array.isArray(tarea.comentarios) && tarea.comentarios.length > 0) {
            const usuario = JSON.parse(localStorage.getItem('usuario') || '{}')
            for (const c of tarea.comentarios) {
              try {
                await tareasApi.crearComentario({
                  tareaId: nueva.id,
                  usuarioId: parseInt(usuario.id),
                  comentario: c.texto
                })
              } catch (e) {
                console.error('Error creando comentario inicial:', e)
              }
            }
          }
        }
        
        await this.cargarTareas()

        // Editada desde su detalle: el detalle que sigue abierto debajo enseña ya los
        // datos nuevos (antes, los de antes de editar)
        if (tarea.id && this.mostrarModalDetalle && this.tareaDetalle?.id === tarea.id) {
          const recargada = this.tareas.find(t => t.id === tarea.id)
            || await tareasApi.obtenerTareaPorId(tarea.id).catch(() => null)
          if (recargada) this.tareaDetalle = { ...recargada }
        }
        
        // Actualizar estadísticas
        if (this.$refs.estadisticas) {
          await this.$refs.estadisticas.cargarEstadisticas()
        }
        
        this.cerrarModal()
      } catch (error) {
        console.error('Error guardando tarea:', error)
        const errData = error.response?.data;
        const detalle = errData?.message || errData?.error || errData?.mensaje || (typeof errData === 'string' ? errData : '') || error.message || '';
        this.mostrarMensaje(detalle ? `Error al guardar la tarea: ${detalle}` : 'Error al guardar la tarea', 'error')
      } finally {
        this.guardandoTarea = false
      }
    },
    
    async handleActualizarTarea(tarea) {
      // Verificar permisos antes de permitir la edición
      if (tarea && tarea.estadoFinal) {
        this.mostrarMensaje('Una tarea completada no se puede editar: reábrela si hay que cambiarla.', 'warning')
        return
      }
      if (!this.puedeEditarTarea(tarea)) {
        this.mostrarMensaje('No tienes permisos para editar esta tarea. Solo los administradores pueden editar tareas creadas por administradores.', 'warning')
        return
      }
      
      try {
        // Obtener la tarea completa para edición
        const tareaCompleta = await tareasApi.obtenerTareaPorId(tarea.id)
        this.tareaEnEdicion = tareaCompleta
        this.mostrarModalCrearTarea = true
      } catch (error) {
        console.error('Error obteniendo tarea para editar:', error)
        this.mostrarMensaje('Error al cargar la tarea para editar', 'error')
      }
    },
    
    async handleCambiarEstado(tareaId, estadoId, motivoBloqueo = null, comentario = null) {
      if (this.cambiandoEstadoTarea) return
      this.cambiandoEstadoTarea = true
      try {
        await tareasApi.cambiarEstadoTarea(tareaId, estadoId, motivoBloqueo)
        // El comentario del cambio, solo si el cambio se ha hecho
        const comentarioGuardado = await this.guardarComentarioDeEstado(tareaId, comentario)
        if (comentarioGuardado) this.mostrarMensaje('Estado actualizado correctamente', 'success')
        await this.cargarTareas()
        
        // Actualizar estadísticas
        if (this.$refs.estadisticas) {
          await this.$refs.estadisticas.cargarEstadisticas()
        }
        
        this.cerrarModalDetalle()
        return true
      } catch (error) {
        console.error('Error cambiando estado:', error)
        this.mostrarMensaje('Error al cambiar el estado', 'error')
        return false
      } finally {
        this.cambiandoEstadoTarea = false
      }
    },

    async handleCompletarConComentario(data) {
      if (this.cambiandoEstadoTarea) return
      this.cambiandoEstadoTarea = true
      try {
        // Primero se completa y después se guarda el comentario: si falla el cambio no
        // queda un comentario suelto que se duplica al reintentar
        await tareasApi.cambiarEstadoTarea(data.tareaId, data.estadoId)
        const comentarioGuardado = await this.guardarComentarioDeEstado(data.tareaId, data.comentario?.contenido)
        
        if (comentarioGuardado) this.mostrarMensaje('Tarea marcada como completada', 'success')
        await this.cargarTareas()
        
        // Actualizar estadísticas
        if (this.$refs.estadisticas) {
          await this.$refs.estadisticas.cargarEstadisticas()
        }
        
        this.cerrarModalDetalle()
        return true
      } catch (error) {
        console.error('Error completando tarea:', error)
        this.mostrarMensaje('Error al completar la tarea', 'error')
        return false
      } finally {
        this.cambiandoEstadoTarea = false
      }
    },

    /** Guarda el comentario de un cambio de estado ya hecho; devuelve si se guardó (o no había). */
    async guardarComentarioDeEstado(tareaId, texto) {
      if (!texto || !texto.trim()) return true
      try {
        const usuario = JSON.parse(localStorage.getItem('usuario') || '{}')
        await tareasApi.crearComentario({ tareaId, usuarioId: usuario.id, comentario: texto.trim() })
        return true
      } catch (error) {
        console.error('Error creando comentario de estado:', error)
        this.mostrarMensaje('El estado se ha cambiado, pero no se pudo guardar el comentario', 'warning')
        return false
      }
    },
    
    async toggleFijada(tarea) {
      try {
        const nuevoEstadoFijada = !tarea.fijada
        // Usar nuevo endpoint PATCH optimizado
        await tareasApi.toggleFijada(tarea.id, nuevoEstadoFijada)
        
        // Actualizar localmente
        tarea.fijada = nuevoEstadoFijada
        
        // Reordenar la lista
        this.aplicarFiltros()
        
        this.mostrarMensaje(
          nuevoEstadoFijada ? 'Tarea fijada correctamente' : 'Tarea desfijada',
          'success'
        )
      } catch (error) {
        console.error('Error al fijar/desfijar tarea:', error)
        this.mostrarMensaje('Error al actualizar el estado de fijado', 'error')
      }
    },
    
    async handleEliminarTarea(tareaId) {
      const confirmacion = await this.$swal.fire({
        icon: 'warning',
        title: '¿Eliminar tarea?',
        text: 'Esta acción no se puede deshacer.',
        showCancelButton: true,
        confirmButtonText: 'Sí, eliminar',
        confirmButtonColor: '#d33',
        cancelButtonText: 'Cancelar',
        reverseButtons: true,
      })

      if (!confirmacion.isConfirmed) return

      try {
        await tareasApi.eliminarTarea(tareaId)
        this.mostrarMensaje('Tarea eliminada correctamente', 'success')
        await this.cargarTareas()
        
        // Actualizar estadísticas
        if (this.$refs.estadisticas) {
          await this.$refs.estadisticas.cargarEstadisticas()
        }
        return true
      } catch (error) {
        console.error('Error eliminando tarea:', error)
        this.mostrarMensaje('Error al eliminar la tarea', 'error')
      }
    },
    
    // Si se elimina, el detalle se cierra: la tarea ya no existe
    async handleEliminarDesdeDetalle(tarea) {
      if (await this.handleEliminarTarea(tarea.id)) this.cerrarModalDetalle()
    },

    async handleVerDetalle(tarea) {
      // Crear una copia de la tarea para forzar reactividad
      this.tareaDetalle = { ...tarea }
      this.mostrarModalDetalle = true
    },

    cerrarModalDetalle() {
      this.mostrarModalDetalle = false
      // Si se abrió desde la campana (?abrirDetalle=ID), se quita de la URL: si no,
      // volver a pulsar la misma tarea no hacía nada y F5 la reabría
      if (this.$route.query.abrirDetalle) {
        const query = { ...this.$route.query }
        delete query.abrirDetalle
        this.$router.replace({ query }).catch(() => {})
      }
      // Limpiar la tarea detalle después de cerrar
      this.$nextTick(() => {
        this.tareaDetalle = null
      })
    },
    
    cerrarModal() {
      this.mostrarModalCrearTarea = false
      // Usar nextTick para limpiar después de que el modal se cierre
      this.$nextTick(() => {
        this.tareaEnEdicion = null
      })
    },

    crearTareaEnFecha(fecha) {
      // Crear una tarea con la fecha preseleccionada
      this.tareaEnEdicion = {
        fechaVencimiento: fecha,
        titulo: '',
        descripcion: '',
        estadoId: 1
      }
      this.mostrarModalCrearTarea = true
    },
    
    formatearFecha(fecha) {
      return fechaES(fecha)
    },

    getPrioridadTexto(prioridad) {
      return textoPrioridad(prioridad)
    },

    // Solo para mostrar: «EN_PROGRESO» -> «En Progreso» (igual que en el detalle de la tarea)
    formatearEstadoNombre(nombre) {
      return nombreEstado(nombre)
    },

    getEstadoIcon(estadoNombre) {
      return iconoEstadoTarea(estadoNombre)
    },
    
    getSnackbarIcon(color) {
      switch (color) {
        case 'success': return 'fas fa-check-circle'
        case 'error': return 'fas fa-exclamation-circle'
        case 'warning': return 'fas fa-exclamation-triangle'
        default: return 'fas fa-info-circle'
      }
    },
    
    mostrarMensaje(message, color = 'success') {
      this.snackbar = {
        show: true,
        message,
        color
      }
      
      // El temporizador de un mensaje anterior no puede ocultar este antes de tiempo
      clearTimeout(this.temporizadorMensaje)
      this.temporizadorMensaje = setTimeout(() => {
        this.snackbar.show = false
      }, 3000)
    }
  }
}
</script>

<style scoped src="./TareasComponent.css"></style>
