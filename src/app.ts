// ============================================================================
// TECNOMARKET PRO - FRONTEND TYPESCRIPT + RENDER API + FIREBASE + PWA INSTALLER
// ============================================================================

const API_BASE_URL = 'https://tecnomarket-vy27.onrender.com';
const ADMIN_EMAIL = 'admin@gmail.com';
const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;
const ACCOUNTS_STORAGE_KEY = 'tm_local_accounts_v1';
const SESSION_STORAGE_KEY = 'tm_local_session_v1';
const PASSWORD_HASH_ITERATIONS = 210000;

const firebaseConfig = {
  apiKey: "AIzaSyBkpfK4KxVMlDhIv4kkBWfcgENZot1XhEA",
  authDomain: "tecnomarket-pwa.firebaseapp.com",
  projectId: "tecnomarket-pwa",
  storageBucket: "tecnomarket-pwa.firebasestorage.app",
  messagingSenderId: "219180933086",
  appId: "1:219180933086:web:8bf8dcecfc8a90fa27074f"
};

interface Producto {
  id: number;
  codigo: string;
  nombre: string;
  categoria: string;
  marca?: string;
  modelo?: string;
  garantia?: string;
  precio: number;
  stock: number;
  descuento?: number;
  imagen?: string;
  descripcion?: string;
  specs?: string;
}

interface Promocion {
  id: number;
  titulo: string;
  descripcion: string;
  descuentoPorcentaje: number;
}

interface ItemCarrito {
  producto: Producto;
  cantidad: number;
}

interface Pedido {
  id: number;
  cliente: string;
  total: number;
  fecha: string;
  estado: string;
  itemsCount?: number;
}

interface CuentaLocal {
  email: string;
  nombre: string;
  salt: string;
  passwordHash: string;
}

interface SesionLocal {
  email: string;
  expiresAt: number;
}

interface UsuarioActual {
  email: string;
  nombre: string;
  esAdministrador: boolean;
}

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

const FALLBACK_PRODUCT_IMG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600"><defs><radialGradient id="g" cx="50%" cy="50%" r="60%"><stop offset="0%" stop-color="#0f2942"/><stop offset="100%" stop-color="#050912"/></radialGradient></defs><rect width="800" height="600" fill="url(#g)"/><rect x="280" y="190" width="240" height="220" rx="28" fill="#0f172a" stroke="#38bdf8" stroke-width="4"/><text x="400" y="314" text-anchor="middle" fill="#38bdf8" font-family="monospace" font-size="42" font-weight="700">TM</text></svg>`
  );

const SEED_PROMOCIONES: Promocion[] = [
  { id: 1, titulo: 'Cyber Ingeniería & Gaming', descripcion: 'Descuento directo en procesadores Ryzen, Intel Core y GPUs RTX/Radeon.', descuentoPorcentaje: 15 },
  { id: 2, titulo: 'Pack Upgrade Almacenamiento & RAM', descripcion: 'Unidades NVMe Gen4 y kits DDR5 6000MHz con envío gratis.', descuentoPorcentaje: 10 },
  { id: 3, titulo: 'Semana OLED 240Hz', descripcion: 'Bono especial al combinar monitor UltraGear OLED con tarjeta gráfica.', descuentoPorcentaje: 12 }
];

let productos: Producto[] = [];
let promociones: Promocion[] = [];
let pedidos: Pedido[] = [];
let carrito: ItemCarrito[] = [];
let categoriaSeleccionada = 'Todas';
let categoriaTiendaSeleccionada = 'Todas';
let ordenTienda = 'destacados';
let usuarioActual: UsuarioActual | null = null;
let modoAutenticacion: 'login' | 'register' = 'login';
let deferredInstallPrompt: BeforeInstallPromptEvent | null = null;
let productoModalActualId: number | null = null;

function formatearMoneda(monto: number): string {
  return `S/ ${Number(monto || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function mostrarToast(mensaje: string): void {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = mensaje;
  container.appendChild(toast);
  setTimeout(() => toast.classList.add('leaving'), 3000);
  setTimeout(() => toast.remove(), 3300);
}

function escaparHTML(valor: string): string {
  return String(valor).replace(/[&<>"']/g, (caracter) => {
    const entidades: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    };
    return entidades[caracter];
  });
}

function obtenerIniciales(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return 'TM';
  return partes.slice(0, 2).map((p) => p[0].toUpperCase()).join('');
}

function obtenerCuentasLocales(): CuentaLocal[] {
  const guardadas = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
  if (!guardadas) return [];
  const cuentas: unknown = JSON.parse(guardadas);
  if (!Array.isArray(cuentas)) {
    throw new Error('El registro de cuentas locales no tiene un formato válido.');
  }
  return cuentas as CuentaLocal[];
}

function convertirHexadecimal(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function calcularHashContrasena(contrasena: string, salt: Uint8Array): Promise<string> {
  if (!window.crypto?.subtle) {
    throw new Error('Este navegador no permite proteger contraseñas en esta conexión. Usa HTTPS o localhost.');
  }
  const saltBuffer = new ArrayBuffer(salt.byteLength);
  new Uint8Array(saltBuffer).set(salt);
  const clave = await window.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(contrasena),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const hash = await window.crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBuffer, iterations: PASSWORD_HASH_ITERATIONS, hash: 'SHA-256' },
    clave,
    256
  );
  return convertirHexadecimal(new Uint8Array(hash));
}

function clasificarUsuario(cuenta: CuentaLocal): UsuarioActual {
  return {
    email: cuenta.email,
    nombre: cuenta.nombre,
    esAdministrador: cuenta.email.toLowerCase() === ADMIN_EMAIL
  };
}

function actualizarInterfazAutenticacion(): void {
  const auth = document.getElementById('auth-screen');
  const topbar = document.getElementById('app-topbar');
  const topbarStatus = document.getElementById('topbar-status');
  const btnSync = document.getElementById('btn-sincronizar');
  const tienda = document.getElementById('storefront');
  const dashboard = document.getElementById('admin-dashboard');
  const btnCambiarVista = document.getElementById('btn-cambiar-vista');
  const cuenta = document.getElementById('cuenta-actual');
  const avatar = document.getElementById('cuenta-avatar');
  const inputCliente = document.getElementById('cliente-nombre') as HTMLInputElement | null;
  const mostrandoTienda = tienda?.classList.contains('hidden') === false;
  const esAdmin = Boolean(usuarioActual?.esAdministrador);

  auth?.classList.toggle('hidden', Boolean(usuarioActual));
  topbar?.classList.toggle('hidden', !usuarioActual);
  topbarStatus?.classList.toggle('hidden', !esAdmin);
  btnSync?.classList.toggle('hidden', !esAdmin);
  tienda?.classList.toggle('hidden', !usuarioActual || (esAdmin && !mostrandoTienda));
  dashboard?.classList.toggle('hidden', !usuarioActual || !esAdmin || mostrandoTienda);

  if (cuenta && usuarioActual) cuenta.textContent = usuarioActual.nombre;
  if (avatar && usuarioActual) avatar.textContent = obtenerIniciales(usuarioActual.nombre);
  if (inputCliente && usuarioActual && !inputCliente.value) inputCliente.value = usuarioActual.nombre;

  btnCambiarVista?.classList.toggle('hidden', !esAdmin);
  if (btnCambiarVista) {
    btnCambiarVista.textContent = mostrandoTienda ? 'Panel Admin' : 'Ver tienda';
  }
}

function mostrarErrorAutenticacion(mensaje: string): void {
  const error = document.getElementById('auth-error');
  if (error) error.textContent = mensaje;
}

function actualizarModoAutenticacion(modo: 'login' | 'register'): void {
  modoAutenticacion = modo;
  const esRegistro = modo === 'register';
  const nombre = document.getElementById('auth-name') as HTMLInputElement | null;
  const grupoNombre = document.getElementById('auth-name-group');
  const contrasena = document.getElementById('auth-password') as HTMLInputElement | null;
  const titulo = document.getElementById('auth-title');
  const descripcion = document.getElementById('auth-description');
  const boton = document.getElementById('btn-auth-submit');
  const ayuda = document.getElementById('auth-password-hint');

  document.querySelectorAll('.auth-mode').forEach((botonModo) => {
    botonModo.classList.toggle('active', botonModo.getAttribute('data-auth-mode') === modo);
  });
  grupoNombre?.classList.toggle('hidden', !esRegistro);
  if (nombre) nombre.required = esRegistro;
  if (contrasena) contrasena.autocomplete = esRegistro ? 'new-password' : 'current-password';
  if (titulo) titulo.textContent = esRegistro ? 'Crea tu cuenta' : 'Inicia sesión';
  if (descripcion) {
    descripcion.textContent = esRegistro
      ? 'Regístrate para guardar tus datos en este dispositivo y preparar tu compra.'
      : 'Ingresa a tu cuenta para explorar el catálogo y gestionar tus pedidos.';
  }
  if (boton) boton.textContent = esRegistro ? 'Crear mi cuenta' : 'Entrar a mi cuenta';
  if (ayuda) ayuda.textContent = esRegistro ? 'Usa al menos 8 caracteres.' : 'Mínimo 8 caracteres.';
  mostrarErrorAutenticacion('');
}

async function procesarAutenticacion(evento: Event): Promise<void> {
  evento.preventDefault();
  mostrarErrorAutenticacion('');
  const emailInput = document.getElementById('auth-email') as HTMLInputElement;
  const passwordInput = document.getElementById('auth-password') as HTMLInputElement;
  const nombreInput = document.getElementById('auth-name') as HTMLInputElement;
  const boton = document.getElementById('btn-auth-submit') as HTMLButtonElement;
  const email = emailInput.value.trim().toLowerCase();
  const contrasena = passwordInput.value;
  boton.disabled = true;
  boton.textContent = modoAutenticacion === 'register' ? 'Creando cuenta…' : 'Verificando…';

  try {
    const cuentas = obtenerCuentasLocales();
    const cuentaExistente = cuentas.find((c) => c.email.toLowerCase() === email);
    let cuenta: CuentaLocal;

    if (modoAutenticacion === 'register') {
      const nombre = nombreInput.value.trim();
      if (nombre.length < 2) throw new Error('Escribe un nombre de al menos 2 caracteres.');
      if (contrasena.length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.');
      if (cuentaExistente) throw new Error('Ya existe una cuenta con ese correo. Inicia sesión.');

      const salt = window.crypto.getRandomValues(new Uint8Array(16));
      cuenta = {
        email,
        nombre,
        salt: convertirHexadecimal(salt),
        passwordHash: await calcularHashContrasena(contrasena, salt)
      };
      localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify([...cuentas, cuenta]));
    } else {
      if (!cuentaExistente) throw new Error('No encontramos una cuenta con ese correo. Puedes crear una nueva.');
      const salt = new Uint8Array(cuentaExistente.salt.match(/.{2}/g)?.map((b) => parseInt(b, 16)) || []);
      const hashIngresado = await calcularHashContrasena(contrasena, salt);
      if (hashIngresado !== cuentaExistente.passwordHash) {
        throw new Error('El correo o la contraseña no son correctos.');
      }
      cuenta = cuentaExistente;
    }

    const usuario = clasificarUsuario(cuenta);
    localStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({ email: usuario.email, expiresAt: Date.now() + SESSION_DURATION_MS } satisfies SesionLocal)
    );
    usuarioActual = usuario;
    passwordInput.value = '';
    actualizarInterfazAutenticacion();
    renderizarProductos();
    renderizarProductosTienda();
    mostrarToast(usuario.esAdministrador ? 'Sesión de administrador iniciada.' : `¡Hola, ${usuario.nombre}! Bienvenido a TecnoMarket.`);
  } catch (error) {
    mostrarErrorAutenticacion(error instanceof Error ? error.message : 'No se pudo completar el acceso.');
  } finally {
    boton.disabled = false;
    boton.textContent = modoAutenticacion === 'register' ? 'Crear mi cuenta' : 'Entrar a mi cuenta';
  }
}

function restaurarSesionLocal(): void {
  const guardada = localStorage.getItem(SESSION_STORAGE_KEY);
  if (!guardada) return;
  try {
    const sesion = JSON.parse(guardada) as SesionLocal;
    if (typeof sesion.email !== 'string' || typeof sesion.expiresAt !== 'number' || sesion.expiresAt <= Date.now()) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      return;
    }
    const cuenta = obtenerCuentasLocales().find((c) => c.email.toLowerCase() === sesion.email.toLowerCase());
    if (!cuenta) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      return;
    }
    usuarioActual = clasificarUsuario(cuenta);
    actualizarInterfazAutenticacion();
  } catch {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  }
}

function cerrarSesionLocal(): void {
  localStorage.removeItem(SESSION_STORAGE_KEY);
  usuarioActual = null;
  document.getElementById('storefront')?.classList.add('hidden');
  actualizarInterfazAutenticacion();
  mostrarToast('Has cerrado sesión correctamente.');
}

// PERSISTENCIA LOCAL Y SINCRONIZACIÓN
function guardarCacheLocal(): void {
  localStorage.setItem('tm_productos', JSON.stringify(productos));
  localStorage.setItem('tm_pedidos', JSON.stringify(pedidos));
  localStorage.setItem('tm_carrito', JSON.stringify(carrito));
}

function normalizarProducto(prod: Producto): Producto {
  const imagen = (prod.imagen || '').trim();
  const imagenValida = /^(https?:\/\/|data:image\/)/i.test(imagen);
  return {
    ...prod,
    marca: prod.marca || '',
    modelo: prod.modelo || '',
    garantia: prod.garantia || '12 meses',
    descuento: Number(prod.descuento || 0),
    descripcion: (prod.descripcion || `Componente original · ${prod.categoria}`).trim(),
    specs: (prod.specs || prod.descripcion || `Componente original · ${prod.categoria}`).trim(),
    imagen: imagenValida ? imagen : FALLBACK_PRODUCT_IMG
  };
}

async function mensajeErrorApi(respuesta: Response, operacion: string): Promise<string> {
  const cuerpo = await respuesta.text();
  if (cuerpo) {
    try {
      const error = JSON.parse(cuerpo) as { mensaje?: string; detail?: string };
      return error.mensaje || error.detail || `${operacion}: ${respuesta.status}.`;
    } catch {
      return `${operacion}: ${cuerpo}`;
    }
  }
  return `${operacion}: ${respuesta.status}.`;
}

function cargarCacheLocal(): void {
  const prodGuardados = localStorage.getItem('tm_productos');
  const pedGuardados = localStorage.getItem('tm_pedidos');
  const carGuardado = localStorage.getItem('tm_carrito');

  productos = prodGuardados ? (JSON.parse(prodGuardados) as Producto[]).map(normalizarProducto) : [];
  pedidos = pedGuardados ? (JSON.parse(pedGuardados) as Pedido[]) : [];
  carrito = carGuardado
    ? (JSON.parse(carGuardado) as ItemCarrito[]).map((i) => ({ ...i, producto: normalizarProducto(i.producto) }))
    : [];
  promociones = [...SEED_PROMOCIONES];
}

function renderizarChipsCategorias(): void {
  const selectCategoria = document.getElementById('prod-categoria') as HTMLSelectElement | null;
  const categoriasBase = selectCategoria
    ? Array.from(selectCategoria.options).map((option) => option.value).filter(Boolean)
    : [];
  const categoriasProductos = productos.map((producto) => producto.categoria).filter(Boolean);
  const categorias = Array.from(new Set([...categoriasBase, ...categoriasProductos])).sort((a, b) => a.localeCompare(b, 'es'));
  const categoriaSeleccionadaFormulario = selectCategoria?.value || categorias[0] || '';

  if (selectCategoria) {
    selectCategoria.innerHTML = categorias
      .map((categoria) => `<option value="${escaparHTML(categoria)}">${escaparHTML(categoria)}</option>`)
      .join('');
    selectCategoria.value = categorias.includes(categoriaSeleccionadaFormulario)
      ? categoriaSeleccionadaFormulario
      : categorias[0] || '';
  }

  const contTienda = document.getElementById('store-categorias');
  if (contTienda) {
    contTienda.innerHTML = ['Todas', ...categorias]
      .map(
        (cat) =>
          `<button class="store-chip ${categoriaTiendaSeleccionada === cat ? 'active' : ''}" data-store-cat="${escaparHTML(cat)}" type="button">${cat === 'Todas' ? 'Todo' : escaparHTML(cat)}</button>`
      )
      .join('');
    contTienda.querySelectorAll('.store-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        categoriaTiendaSeleccionada = chip.getAttribute('data-store-cat') || 'Todas';
        renderizarChipsCategorias();
        renderizarProductosTienda();
      });
    });
  }

  const contAdmin = document.getElementById('contenedor-categorias');
  if (contAdmin) {
    contAdmin.innerHTML = ['Todas', ...categorias]
      .map(
        (cat) =>
          `<button class="chip ${categoriaSeleccionada === cat ? 'active' : ''}" data-cat="${escaparHTML(cat)}" type="button">${escaparHTML(cat)}</button>`
      )
      .join('');
    contAdmin.querySelectorAll('.chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        categoriaSeleccionada = chip.getAttribute('data-cat') || 'Todas';
        renderizarChipsCategorias();
        renderizarProductos();
      });
    });
  }
}

async function sincronizarConBackend(): Promise<void> {
  const lblLatencia = document.getElementById('api-latencia');
  const lblSync = document.getElementById('diag-sync');
  const inicio = performance.now();

  try {
    const resp = await fetch(`${API_BASE_URL}/api/productos`);
    if (resp.ok) {
      const data = (await resp.json()) as Producto[];
      if (Array.isArray(data)) {
        productos = data.map(normalizarProducto);
      }
      const ms = Math.round(performance.now() - inicio);
      if (lblLatencia) lblLatencia.textContent = `${ms} ms`;
    } else if (lblLatencia) {
      lblLatencia.textContent = 'Caché';
    }
  } catch {
    if (lblLatencia) lblLatencia.textContent = 'Offline';
  }

  if (lblSync) lblSync.textContent = new Date().toLocaleTimeString();
  guardarCacheLocal();
  actualizarKPIs();
  renderizarChipsCategorias();
  renderizarProductos();
  renderizarProductosTienda();
}
function actualizarKPIs(): void {
  const elProd = document.getElementById('kpi-total-productos');
  const elCats = document.getElementById('kpi-categorias-activas');
  const elStock = document.getElementById('kpi-total-stock');
  const elValor = document.getElementById('kpi-valor-inventario');
  const elPedidos = document.getElementById('kpi-total-pedidos');
  const heroStat = document.getElementById('hero-stat-productos');
  const badgeCat = document.getElementById('badge-tab-catalogo');
  const badgePro = document.getElementById('badge-tab-promos');
  const badgePed = document.getElementById('badge-tab-pedidos');

  const categoriasUnicas = new Set(productos.map((p) => p.categoria)).size;
  const totalStock = productos.reduce((acc, p) => acc + Number(p.stock || 0), 0);
  const valorTotal = productos.reduce((acc, p) => acc + Number(p.precio || 0) * Number(p.stock || 0), 0);

  if (elProd) elProd.textContent = String(productos.length);
  if (elCats) elCats.textContent = `${categoriasUnicas} categorías activas`;
  if (elStock) elStock.textContent = String(totalStock);
  if (elValor) elValor.textContent = formatearMoneda(valorTotal);
  if (elPedidos) elPedidos.textContent = String(pedidos.length);
  if (heroStat) heroStat.textContent = `${productos.length}+`;
  if (badgeCat) badgeCat.textContent = String(productos.length);
  if (badgePro) badgePro.textContent = String(promociones.length);
  if (badgePed) badgePed.textContent = String(pedidos.length);
}

// RENDERIZADO ADMIN
function renderizarProductos(): void {
  const grid = document.getElementById('grid-productos');
  const inputBuscar = document.getElementById('input-buscar') as HTMLInputElement | null;
  if (!grid) return;

  const termino = (inputBuscar?.value || '').toLowerCase().trim();
  const filtrados = productos.filter((p) => {
    const coincideCat = categoriaSeleccionada === 'Todas' || p.categoria === categoriaSeleccionada;
    const coincideTexto = `${p.nombre} ${p.codigo} ${p.categoria} ${p.specs || ''}`.toLowerCase().includes(termino);
    return coincideCat && coincideTexto;
  });

  if (filtrados.length === 0) {
    grid.innerHTML = `<p class="store-empty">No se encontraron componentes con ese filtro.</p>`;
    return;
  }

  grid.innerHTML = filtrados
    .map((p, idx) => {
      const stockClass = p.stock <= 0 ? 'out' : p.stock <= 5 ? 'low' : '';
      const stockText = p.stock <= 0 ? 'Agotado' : `Stock: ${p.stock}`;
      const imgUrl = escaparHTML(p.imagen || FALLBACK_PRODUCT_IMG);
      return `
      <article class="product-card" style="--i:${idx}">
        <div class="admin-card-thumb">
          <img src="${imgUrl}" alt="${escaparHTML(p.nombre)}" loading="lazy" onerror="this.onerror=null;this.src='${FALLBACK_PRODUCT_IMG}';" />
        </div>
        <div class="admin-card-body">
          <div>
            <div class="card-top">
              <span class="sku-tag">${escaparHTML(p.codigo)}</span>
              <span class="stock-tag ${stockClass}">${stockText}</span>
            </div>
            <h3 class="product-title">${escaparHTML(p.nombre)}</h3>
            <span class="product-cat">${escaparHTML(p.categoria)}</span>
          </div>
          <div>
            <div class="product-price">${formatearMoneda(p.precio)}</div>
            <div class="card-actions">
              ${usuarioActual?.esAdministrador ? `
                <button class="btn btn-primary" data-add="${p.id}" type="button">+ Carrito</button>
                <button class="btn btn-outline" data-edit="${p.id}" type="button" aria-label="Editar ${escaparHTML(p.nombre)}">Editar</button>
                <button class="btn btn-danger" data-del="${p.id}" type="button" aria-label="Eliminar ${escaparHTML(p.nombre)}">Borrar</button>
              ` : ''}
            </div>
          </div>
        </div>
      </article>`;
    })
    .join('');

  grid.querySelectorAll('[data-add]').forEach((btn) =>
    btn.addEventListener('click', () => agregarAlCarrito(Number(btn.getAttribute('data-add'))))
  );
  grid.querySelectorAll('[data-edit]').forEach((btn) =>
    btn.addEventListener('click', () => cargarProductoEnFormulario(Number(btn.getAttribute('data-edit'))))
  );
  grid.querySelectorAll('[data-del]').forEach((btn) =>
    btn.addEventListener('click', () => eliminarProducto(Number(btn.getAttribute('data-del'))))
  );
}

// RENDERIZADO ESCAPARATE DE CLIENTES
function renderizarProductosTienda(): void {
  const grid = document.getElementById('store-grid-productos');
  const inputBuscar = document.getElementById('input-store-buscar') as HTMLInputElement | null;
  if (!grid) return;

  const termino = (inputBuscar?.value || '').toLowerCase().trim();
  const filtrados = productos
    .filter((p) => {
      const coincideCat = categoriaTiendaSeleccionada === 'Todas' || p.categoria === categoriaTiendaSeleccionada;
      const coincideBusq = `${p.nombre} ${p.codigo} ${p.categoria} ${p.specs || ''}`.toLowerCase().includes(termino);
      return coincideCat && coincideBusq;
    })
    .sort((a, b) => {
      if (ordenTienda === 'precio-asc') return a.precio - b.precio;
      if (ordenTienda === 'precio-desc') return b.precio - a.precio;
      if (ordenTienda === 'nombre-asc') return a.nombre.localeCompare(b.nombre, 'es');
      return a.id - b.id;
    });

  if (filtrados.length === 0) {
    grid.innerHTML = '<p class="store-empty">No encontramos hardware con esos filtros. Intenta otra búsqueda o categoría.</p>';
    return;
  }

  grid.innerHTML = filtrados
    .map((producto, idx) => {
      const stockClass = producto.stock <= 0 ? 'out' : producto.stock <= 5 ? 'low' : '';
      const stockLabel = producto.stock <= 0 ? 'Agotado' : producto.stock <= 5 ? `Últimas ${producto.stock} uds.` : `${producto.stock} disponibles`;
      const imgUrl = escaparHTML(producto.imagen || FALLBACK_PRODUCT_IMG);

      return `
      <article class="store-product-card" style="--i:${idx}">
        <div class="store-product-media" data-quickview="${producto.id}" title="Ver detalles">
          <img src="${imgUrl}" alt="${escaparHTML(producto.nombre)}" loading="lazy" onerror="this.onerror=null;this.src='${FALLBACK_PRODUCT_IMG}';" />
          <span class="media-badge-top">${escaparHTML(producto.categoria)}</span>
          <span class="media-sku">${escaparHTML(producto.codigo)}</span>
        </div>
        <div class="store-product-info">
          <h3>${escaparHTML(producto.nombre)}</h3>
          <p class="store-product-specs">${escaparHTML(producto.specs || producto.categoria)}</p>
          <div class="store-product-bottom">
            <div class="store-price-col">
              <strong>${formatearMoneda(producto.precio)}</strong>
              <span class="store-stock ${stockClass}">${stockLabel}</span>
            </div>
            <div class="store-card-btns">
              <button class="btn btn-outline" data-quickview="${producto.id}" type="button">Ver</button>
              <button class="btn btn-primary" data-store-add="${producto.id}" type="button" ${producto.stock <= 0 ? 'disabled' : ''}>
                ${producto.stock <= 0 ? 'Agotado' : '+ Añadir'}
              </button>
            </div>
          </div>
        </div>
      </article>`;
    })
    .join('');

  grid.querySelectorAll('[data-store-add]').forEach((boton) =>
    boton.addEventListener('click', () => agregarAlCarrito(Number(boton.getAttribute('data-store-add'))))
  );
  grid.querySelectorAll('[data-quickview]').forEach((el) =>
    el.addEventListener('click', () => abrirVistaRapida(Number(el.getAttribute('data-quickview'))))
  );
}

// VISTA RÁPIDA DE PRODUCTO
function abrirVistaRapida(id: number): void {
  const prod = productos.find((p) => p.id === id);
  if (!prod) return;
  productoModalActualId = id;

  const modal = document.getElementById('modal-producto');
  const img = document.getElementById('modal-prod-img') as HTMLImageElement | null;
  const cat = document.getElementById('modal-prod-cat');
  const sku = document.getElementById('modal-prod-sku');
  const nombre = document.getElementById('modal-prod-nombre');
  const specs = document.getElementById('modal-prod-specs');
  const precio = document.getElementById('modal-prod-precio');
  const stock = document.getElementById('modal-prod-stock');
  const btnAdd = document.getElementById('btn-modal-agregar') as HTMLButtonElement | null;

  if (img) {
    img.src = prod.imagen || FALLBACK_PRODUCT_IMG;
    img.alt = prod.nombre;
    img.onerror = () => { img.src = FALLBACK_PRODUCT_IMG; };
  }
  if (cat) cat.textContent = prod.categoria;
  if (sku) sku.textContent = prod.codigo;
  if (nombre) nombre.textContent = prod.nombre;
  if (specs) specs.textContent = prod.specs || 'Hardware original con garantía oficial TecnoMarket.';
  if (precio) precio.textContent = formatearMoneda(prod.precio);
  if (stock) {
    stock.textContent = prod.stock > 0 ? `${prod.stock} en stock` : 'Sin stock';
    stock.className = `stock-tag ${prod.stock <= 0 ? 'out' : prod.stock <= 5 ? 'low' : ''}`;
  }
  if (btnAdd) {
    btnAdd.disabled = prod.stock <= 0;
    btnAdd.textContent = prod.stock <= 0 ? 'Producto agotado' : 'Agregar al carrito';
  }
  modal?.classList.add('open');
  modal?.setAttribute('aria-hidden', 'false');
}

function cerrarVistaRapida(): void {
  const modal = document.getElementById('modal-producto');
  modal?.classList.remove('open');
  modal?.setAttribute('aria-hidden', 'true');
  productoModalActualId = null;
}

// CRUD DE PRODUCTOS (ADMIN)
function actualizarVistaPreviaImagen(url: string): void {
  const preview = document.getElementById('prod-img-preview');
  if (!preview) return;
  const limpia = url.trim();
  if (!limpia) {
    preview.classList.add('hidden');
    preview.innerHTML = '';
    return;
  }
  preview.classList.remove('hidden');
  preview.innerHTML = `<img src="${escaparHTML(limpia)}" alt="Vista previa" onerror="this.onerror=null;this.src='${FALLBACK_PRODUCT_IMG}';" />`;
}

function cargarProductoEnFormulario(id: number): void {
  if (!usuarioActual?.esAdministrador) return;
  const prod = productos.find((p) => p.id === id);
  if (!prod) return;

  (document.getElementById('prod-id') as HTMLInputElement).value = String(prod.id);
  (document.getElementById('prod-codigo') as HTMLInputElement).value = prod.codigo;
  (document.getElementById('prod-nombre') as HTMLInputElement).value = prod.nombre;
  (document.getElementById('prod-categoria') as HTMLSelectElement).value = prod.categoria;
  (document.getElementById('prod-precio') as HTMLInputElement).value = String(prod.precio);
  (document.getElementById('prod-stock') as HTMLInputElement).value = String(prod.stock);
  (document.getElementById('prod-specs') as HTMLInputElement).value = prod.specs || '';
  (document.getElementById('prod-imagen') as HTMLInputElement).value =
    prod.imagen && /^https?:\/\//i.test(prod.imagen) ? prod.imagen : '';
  actualizarVistaPreviaImagen(prod.imagen || '');

  const titulo = document.getElementById('form-titulo');
  const btnCancelar = document.getElementById('btn-cancelar-edicion');
  if (titulo) titulo.textContent = 'Editar Componente';
  if (btnCancelar) btnCancelar.style.display = 'block';
  document.getElementById('form-producto')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function limpiarFormulario(): void {
  (document.getElementById('form-producto') as HTMLFormElement | null)?.reset();
  (document.getElementById('prod-id') as HTMLInputElement).value = '';
  actualizarVistaPreviaImagen('');
  const titulo = document.getElementById('form-titulo');
  const btnCancelar = document.getElementById('btn-cancelar-edicion');
  if (titulo) titulo.textContent = 'Registrar Componente';
  if (btnCancelar) btnCancelar.style.display = 'none';
}

async function guardarProducto(e: Event): Promise<void> {
  e.preventDefault();
  if (!usuarioActual?.esAdministrador) return;

  const idStr = (document.getElementById('prod-id') as HTMLInputElement).value;
  const categoria = (document.getElementById('prod-categoria') as HTMLSelectElement).value;
  const imagenInput = (document.getElementById('prod-imagen') as HTMLInputElement).value.trim();
  const specs = (document.getElementById('prod-specs') as HTMLInputElement).value.trim();
  const actual = idStr ? productos.find((p) => p.id === Number(idStr)) : undefined;
  const botonGuardar = document.getElementById('btn-guardar-prod') as HTMLButtonElement | null;

  if (idStr && !actual) {
    mostrarToast('No se encontró el producto seleccionado. Sincroniza el catálogo e inténtalo de nuevo.');
    return;
  }
  if (imagenInput && !/^https?:\/\//i.test(imagenInput)) {
    mostrarToast('La imagen debe ser una dirección HTTPS o HTTP válida.');
    return;
  }

  const nuevo = normalizarProducto({
    ...actual,
    id: idStr ? Number(idStr) : 0,
    codigo: (document.getElementById('prod-codigo') as HTMLInputElement).value.trim().toUpperCase(),
    nombre: (document.getElementById('prod-nombre') as HTMLInputElement).value.trim(),
    categoria,
    precio: Number((document.getElementById('prod-precio') as HTMLInputElement).value),
    stock: Number((document.getElementById('prod-stock') as HTMLInputElement).value),
    specs,
    imagen: imagenInput || actual?.imagen || FALLBACK_PRODUCT_IMG,
    descripcion: actual?.descripcion || `Componente original · ${categoria}`
  });

  if (botonGuardar) {
    botonGuardar.disabled = true;
    botonGuardar.textContent = 'Guardando…';
  }
  try {
    const respuesta = await fetch(`${API_BASE_URL}/api/productos${idStr ? `/${idStr}` : ''}`, {
      method: idStr ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(nuevo)
    });
    if (!respuesta.ok) {
      throw new Error(await mensajeErrorApi(respuesta, 'No se pudo guardar el producto en el backend'));
    }

    const guardado = normalizarProducto((await respuesta.json()) as Producto);
    if (idStr) {
      productos = productos.map((producto) => producto.id === guardado.id ? guardado : producto);
    } else {
      productos.push(guardado);
    }
    guardarCacheLocal();
    actualizarKPIs();
    renderizarChipsCategorias();
    renderizarProductos();
    renderizarProductosTienda();
    limpiarFormulario();
    mostrarToast(idStr ? `Componente ${guardado.codigo} actualizado en el backend.` : `Componente ${guardado.codigo} registrado en el backend.`);
  } catch (error) {
    console.error('[Catálogo] No se pudo guardar el producto:', error);
    mostrarToast(error instanceof Error ? error.message : 'No se pudo guardar el producto. Verifica la conexión con el backend.');
  } finally {
    if (botonGuardar) {
      botonGuardar.disabled = false;
      botonGuardar.textContent = 'Guardar Componente';
    }
  }
}

async function eliminarProducto(id: number): Promise<void> {
  if (!usuarioActual?.esAdministrador) return;
  try {
    const respuesta = await fetch(`${API_BASE_URL}/api/productos/${id}`, { method: 'DELETE' });
    if (!respuesta.ok) {
      throw new Error(await mensajeErrorApi(respuesta, 'No se pudo eliminar el producto del backend'));
    }
    productos = productos.filter((producto) => producto.id !== id);
    guardarCacheLocal();
    actualizarKPIs();
    renderizarChipsCategorias();
    renderizarProductos();
    renderizarProductosTienda();
    mostrarToast('Componente eliminado del backend.');
  } catch (error) {
    console.error('[Catálogo] No se pudo eliminar el producto:', error);
    mostrarToast(error instanceof Error ? error.message : 'No se pudo eliminar el producto. Verifica la conexión con el backend.');
  }
}

// CARRITO CON CONTROLES +/- Y PEDIDOS
function agregarAlCarrito(id: number): void {
  const prod = productos.find((p) => p.id === id);
  if (!prod || prod.stock <= 0) {
    mostrarToast('Este producto no tiene stock disponible.');
    return;
  }

  const existente = carrito.find((item) => item.producto.id === id);
  if (existente) {
    if (existente.cantidad >= prod.stock) {
      mostrarToast(`Solo hay ${prod.stock} unidades disponibles de ${prod.nombre}.`);
      return;
    }
    existente.cantidad += 1;
  } else {
    carrito.push({ producto: prod, cantidad: 1 });
  }

  guardarCacheLocal();
  renderizarCarrito(true);
  mostrarToast(`${prod.nombre} agregado al carrito.`);
}

function cambiarCantidadCarrito(id: number, delta: number): void {
  const item = carrito.find((i) => i.producto.id === id);
  if (!item) return;
  const nueva = item.cantidad + delta;
  if (nueva <= 0) {
    carrito = carrito.filter((i) => i.producto.id !== id);
  } else if (nueva <= item.producto.stock) {
    item.cantidad = nueva;
  } else {
    mostrarToast(`Stock máximo alcanzado (${item.producto.stock} uds.).`);
  }
  guardarCacheLocal();
  renderizarCarrito();
}

function renderizarCarrito(animarBadge = false): void {
  const contenedor = document.getElementById('carrito-items');
  const contador = document.getElementById('carrito-contador');
  const totalEl = document.getElementById('carrito-total');

  const totalItems = carrito.reduce((acc, i) => acc + i.cantidad, 0);
  const montoTotal = carrito.reduce((acc, i) => acc + i.producto.precio * i.cantidad, 0);

  if (contador) {
    contador.textContent = String(totalItems);
    if (animarBadge) {
      contador.classList.remove('pop');
      void contador.offsetWidth;
      contador.classList.add('pop');
    }
  }
  if (totalEl) totalEl.textContent = formatearMoneda(montoTotal);
  if (!contenedor) return;

  if (carrito.length === 0) {
    contenedor.innerHTML = `<p class="store-empty">Tu carrito está vacío. Agrega componentes desde el catálogo.</p>`;
    return;
  }

  contenedor.innerHTML = carrito
    .map(
      (item) => `
      <div class="cart-item">
        <img class="cart-thumb" src="${escaparHTML(item.producto.imagen || FALLBACK_PRODUCT_IMG)}" alt="${escaparHTML(item.producto.nombre)}" onerror="this.onerror=null;this.src='${FALLBACK_PRODUCT_IMG}';" />
        <div class="cart-item-info">
          <strong>${escaparHTML(item.producto.nombre)}</strong>
          <span class="cart-item-unit">${formatearMoneda(item.producto.precio)} c/u</span>
          <div class="cart-qty">
            <button class="qty-btn" type="button" data-qty-dec="${item.producto.id}" aria-label="Reducir cantidad">−</button>
            <span>${item.cantidad}</span>
            <button class="qty-btn" type="button" data-qty-inc="${item.producto.id}" aria-label="Aumentar cantidad">+</button>
          </div>
        </div>
        <div class="cart-item-right">
          <strong class="cart-subtotal">${formatearMoneda(item.cantidad * item.producto.precio)}</strong>
          <button class="cart-remove" type="button" data-qty-rem="${item.producto.id}">Quitar</button>
        </div>
      </div>`
    )
    .join('');

  contenedor.querySelectorAll('[data-qty-dec]').forEach((b) =>
    b.addEventListener('click', () => cambiarCantidadCarrito(Number(b.getAttribute('data-qty-dec')), -1))
  );
  contenedor.querySelectorAll('[data-qty-inc]').forEach((b) =>
    b.addEventListener('click', () => cambiarCantidadCarrito(Number(b.getAttribute('data-qty-inc')), 1))
  );
  contenedor.querySelectorAll('[data-qty-rem]').forEach((b) =>
    b.addEventListener('click', () => cambiarCantidadCarrito(Number(b.getAttribute('data-qty-rem')), -999))
  );
}

function procesarPedido(): void {
  if (carrito.length === 0) {
    mostrarToast('Agrega al menos un componente al carrito.');
    return;
  }

  const inputCliente = document.getElementById('cliente-nombre') as HTMLInputElement | null;
  const cliente = inputCliente?.value.trim() || usuarioActual?.nombre || 'Cliente TecnoMarket';
  const total = carrito.reduce((acc, i) => acc + i.producto.precio * i.cantidad, 0);
  const itemsCount = carrito.reduce((acc, i) => acc + i.cantidad, 0);

  const nuevoPedido: Pedido = {
    id: Date.now(),
    cliente,
    total,
    itemsCount,
    fecha: new Date().toLocaleString('es-PE'),
    estado: navigator.onLine ? 'Sincronizado Render/Cloud' : 'Guardado Offline (Pendiente)'
  };

  pedidos.unshift(nuevoPedido);
  carrito = [];
  guardarCacheLocal();
  renderizarCarrito();
  renderizarPedidos();
  actualizarKPIs();

  document.getElementById('modal-carrito')?.classList.remove('open');
  mostrarToast(`Pedido #${nuevoPedido.id.toString().slice(-4)} emitido correctamente.`);
}

function renderizarPromociones(): void {
  const gridAdmin = document.getElementById('grid-promociones');
  const stripTienda = document.getElementById('store-promos-strip');

  if (gridAdmin) {
    gridAdmin.innerHTML = promociones
      .map(
        (pr) => `
        <article class="promo-card">
          <span class="promo-discount">-${pr.descuentoPorcentaje}% OFF</span>
          <h3>${escaparHTML(pr.titulo)}</h3>
          <p style="color:#94a3b8; font-size:0.86rem; margin-top:0.4rem;">${escaparHTML(pr.descripcion)}</p>
        </article>`
      )
      .join('');
  }

  if (stripTienda) {
    stripTienda.innerHTML = promociones
      .map(
        (pr) => `
        <article class="store-promo-banner">
          <div>
            <h3>${escaparHTML(pr.titulo)}</h3>
            <p>${escaparHTML(pr.descripcion)}</p>
          </div>
          <span class="promo-discount" style="margin:0; flex-shrink:0;">-${pr.descuentoPorcentaje}%</span>
        </article>`
      )
      .join('');
  }
}

function renderizarPedidos(): void {
  const lista = document.getElementById('lista-pedidos');
  if (!lista) return;
  if (pedidos.length === 0) {
    lista.innerHTML = `<p class="store-empty">Aún no hay pedidos registrados.</p>`;
    return;
  }
  lista.innerHTML = pedidos
    .map(
      (pe) => `
      <div class="order-item">
        <div>
          <strong>Pedido #${pe.id.toString().slice(-5)} · ${escaparHTML(pe.cliente)}</strong>
          <div style="font-size:0.78rem; color:#94a3b8; margin-top:0.2rem;">
            ${escaparHTML(pe.fecha)} · ${pe.itemsCount ? `${pe.itemsCount} artículos · ` : ''}${escaparHTML(pe.estado)}
          </div>
        </div>
        <strong style="font-family:var(--font-mono); color:#38bdf8; font-size:1.1rem;">${formatearMoneda(pe.total)}</strong>
      </div>`
    )
    .join('');
}

// PWA & SERVICE WORKER
function configurarPWA(): void {
  const btnInstalar = document.getElementById('btn-instalar-pwa') as HTMLButtonElement | null;
  const diagSw = document.getElementById('diag-sw');
  const diagDisplay = document.getElementById('diag-display');
  const badgeConexion = document.getElementById('conexion-badge');
  const textoConexion = document.getElementById('conexion-texto');
  const fbEstado = document.getElementById('firebase-estado');

  if (fbEstado) fbEstado.textContent = firebaseConfig.projectId;
  const esStandalone = window.matchMedia('(display-mode: standalone)').matches;
  if (diagDisplay) diagDisplay.textContent = esStandalone ? 'App de Escritorio' : 'Navegador Web';
  if (btnInstalar && !esStandalone) btnInstalar.style.display = 'inline-flex';

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', async () => {
      try {
        await navigator.serviceWorker.register('./service-worker.js');
        if (diagSw) diagSw.textContent = 'Activo (Cache ON)';
      } catch {
        if (diagSw) diagSw.textContent = 'Error en SW';
      }
    });
  }

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    deferredInstallPrompt = e as BeforeInstallPromptEvent;
    if (btnInstalar) btnInstalar.style.display = 'inline-flex';
  });

  btnInstalar?.addEventListener('click', async () => {
    if (!deferredInstallPrompt) {
      mostrarToast('Abre el menú del navegador y selecciona “Instalar TecnoMarket”.');
      return;
    }
    await deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    if (outcome === 'accepted') mostrarToast('Instalando TecnoMarket...');
    deferredInstallPrompt = null;
    btnInstalar.style.display = 'none';
  });

  const actualizarRed = (): void => {
    const online = navigator.onLine;
    if (textoConexion) textoConexion.textContent = online ? 'Online' : 'Offline';
    badgeConexion?.classList.toggle('offline', !online);
  };
  window.addEventListener('online', actualizarRed);
  window.addEventListener('offline', actualizarRed);
  actualizarRed();
}

function inicializarApp(): void {
  cargarCacheLocal();
  actualizarKPIs();
  renderizarProductos();
  renderizarProductosTienda();
  renderizarPromociones();
  renderizarPedidos();
  renderizarCarrito();
  configurarPWA();
  sincronizarConBackend();

  document.getElementById('form-producto')?.addEventListener('submit', guardarProducto);
  document.getElementById('prod-imagen')?.addEventListener('input', (e) => {
    actualizarVistaPreviaImagen((e.target as HTMLInputElement).value);
  });
  document.getElementById('form-auth')?.addEventListener('submit', procesarAutenticacion);
  document.getElementById('btn-toggle-password')?.addEventListener('click', () => {
    const pass = document.getElementById('auth-password') as HTMLInputElement | null;
    const btn = document.getElementById('btn-toggle-password');
    if (!pass || !btn) return;
    const mostrar = pass.type === 'password';
    pass.type = mostrar ? 'text' : 'password';
    btn.textContent = mostrar ? 'Ocultar' : 'Ver';
  });

  document.querySelectorAll('.auth-mode').forEach((boton) =>
    boton.addEventListener('click', () =>
      actualizarModoAutenticacion(boton.getAttribute('data-auth-mode') === 'register' ? 'register' : 'login')
    )
  );

  document.getElementById('btn-cerrar-sesion')?.addEventListener('click', cerrarSesionLocal);
  document.getElementById('btn-cambiar-vista')?.addEventListener('click', () => {
    const tienda = document.getElementById('storefront');
    const panelVisible = document.getElementById('admin-dashboard')?.classList.contains('hidden') === false;
    tienda?.classList.toggle('hidden', !panelVisible);
    document.getElementById('admin-dashboard')?.classList.toggle('hidden', panelVisible);
    actualizarInterfazAutenticacion();
  });

  document.getElementById('input-store-buscar')?.addEventListener('input', renderizarProductosTienda);
  document.getElementById('select-store-orden')?.addEventListener('change', (e) => {
    ordenTienda = (e.target as HTMLSelectElement).value;
    renderizarProductosTienda();
  });

  document.querySelectorAll('#store-categorias .store-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('#store-categorias .store-chip').forEach((el) => el.classList.remove('active'));
      chip.classList.add('active');
      categoriaTiendaSeleccionada = chip.getAttribute('data-store-cat') || 'Todas';
      renderizarProductosTienda();
    });
  });

  document.getElementById('btn-cancelar-edicion')?.addEventListener('click', limpiarFormulario);
  document.getElementById('input-buscar')?.addEventListener('input', renderizarProductos);
  document.getElementById('btn-sincronizar')?.addEventListener('click', () => {
    mostrarToast('Sincronizando catálogo...');
    sincronizarConBackend();
  });

  document.querySelectorAll('#contenedor-categorias .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('#contenedor-categorias .chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      categoriaSeleccionada = chip.getAttribute('data-cat') || 'Todas';
      renderizarProductos();
    });
  });

  document.querySelectorAll('.view-tabs .tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.view-tabs .tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.view-section').forEach((s) => s.classList.remove('active'));
      btn.classList.add('active');
      const targetId = btn.getAttribute('data-tab');
      if (targetId) document.getElementById(targetId)?.classList.add('active');
    });
  });

  // Modal vista rápida
  document.getElementById('btn-cerrar-modal-prod')?.addEventListener('click', cerrarVistaRapida);
  document.getElementById('modal-producto')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) cerrarVistaRapida();
  });
  document.getElementById('btn-modal-agregar')?.addEventListener('click', () => {
    if (productoModalActualId !== null) {
      agregarAlCarrito(productoModalActualId);
      cerrarVistaRapida();
    }
  });

  // Drawer Carrito
  const modalCarrito = document.getElementById('modal-carrito');
  document.getElementById('btn-abrir-carrito')?.addEventListener('click', () => modalCarrito?.classList.add('open'));
  document.getElementById('btn-cerrar-carrito')?.addEventListener('click', () => modalCarrito?.classList.remove('open'));
  modalCarrito?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) modalCarrito.classList.remove('open');
  });
  document.getElementById('btn-vaciar-carrito')?.addEventListener('click', () => {
    carrito = [];
    guardarCacheLocal();
    renderizarCarrito();
  });
  document.getElementById('btn-procesar-pedido')?.addEventListener('click', procesarPedido);

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      cerrarVistaRapida();
      modalCarrito?.classList.remove('open');
    }
  });

  restaurarSesionLocal();
  actualizarInterfazAutenticacion();
}

document.addEventListener('DOMContentLoaded', inicializarApp);