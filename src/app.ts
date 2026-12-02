// ============================================================================
// TECNOMARKET PRO - FRONTEND TYPESCRIPT + API + FIRESTORE + PWA
// ============================================================================

const isLocalFrontend =
  window.location.protocol === 'file:' ||
  ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname);
const configuredApiBaseUrl = (
  window as Window & { TECNOMARKET_CONFIG?: { apiBaseUrl?: string } }
).TECNOMARKET_CONFIG?.apiBaseUrl?.trim();
const API_BASE_URL = isLocalFrontend
  ? 'http://localhost:10000'
  : configuredApiBaseUrl || 'https://tecnomarket-vy27.onrender.com';
const ADMIN_EMAIL = 'admin@gmail.com';
const WHATSAPP_PHONE = '51999999999'; // Cambia este número por el WhatsApp real de la tienda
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
}

interface Promocion {
  id: number;
  titulo: string;
  descripcion: string;
  descuentoPorcentaje: number;
  activa?: boolean;
}

interface ItemCarrito {
  producto: Producto;
  cantidad: number;
}

interface DetallePedido {
  productoId: number;
  codigo: string;
  nombre: string;
  cantidad: number;
  precioUnitario: number;
  descuentoPorcentaje: number;
  subtotal: number;
}

interface Pedido {
  id: number;
  codigoSeguimiento?: string;
  cliente: string;
  documento?: string;
  metodoPago?: string;
  subtotal?: number;
  igv?: number;
  total: number;
  fecha: string;
  estado: string;
  items?: DetallePedido[];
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

interface JsPDFInstance {
  setFontSize(size: number): void;
  text(text: string, x: number, y: number): void;
  line(x1: number, y1: number, x2: number, y2: number): void;
  save(filename: string): void;
}

interface ChartInstance {
  destroy(): void;
}

const FALLBACK_PRODUCT_IMG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600"><defs><radialGradient id="g" cx="50%" cy="50%" r="60%"><stop offset="0%" stop-color="#0f2942"/><stop offset="100%" stop-color="#050912"/></radialGradient></defs><rect width="800" height="600" fill="url(#g)"/><rect x="280" y="190" width="240" height="220" rx="28" fill="#0f172a" stroke="#38bdf8" stroke-width="4"/><text x="400" y="314" text-anchor="middle" fill="#38bdf8" font-family="monospace" font-size="42" font-weight="700">TM</text></svg>`
  );

const IMAGEN_POR_CATEGORIA: Record<string, string> = {
  'Tarjetas Gráficas': './images/products/gpu-rtx4070.jpg',
  'Procesadores': './images/products/cpu-ryzen7.jpg',
  'Almacenamiento': './images/products/ssd-990pro.jpg',
  'Periféricos': './images/products/per-mouse-gpro.jpg',
  'Laptops': './images/products/lap-rog-strix.jpg',
  'Monitores': './images/products/mon-lg-oled.jpg',
  'Memorias RAM': './images/products/ram-ddr5-32gb.jpg',
  'Placas Madre': './images/products/motherboard-b650.jpg',
  'Audio': './images/products/headphones-hyperx.jpg',
  'Fuentes de Poder': './images/products/psu-corsair.jpg',
  'Refrigeración': './images/products/cooler-nzxt.jpg',
  'Gabinetes': './images/products/case-lianli.jpg',
  'Redes': './images/products/router-tplink.jpg',
  'Mobiliario': './images/products/chair-razer.jpg'
};

const ESTADOS_PEDIDO = [
  'Pendiente',
  'Pagado',
  'En Preparación',
  'Listo para Recojo',
  'Entregado',
  'Cancelado'
];

// Estado global de la aplicación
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
let tipoCambioUsd = 3.75;
let chartCategorias: ChartInstance | null = null;

// ============================================================================
// UTILIDADES GENERALES
// ============================================================================
function formatearMoneda(monto: number): string {
  return `S/ ${Number(monto || 0).toLocaleString('es-PE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function obtenerPrecioFinal(prod: Producto): number {
  const descuento = Number(prod.descuento || 0);
  if (descuento <= 0) return Number(prod.precio || 0);
  return Math.round(Number(prod.precio || 0) * (1 - descuento / 100) * 100) / 100;
}

function normalizarProducto(prod: Producto): Producto {
  const imagen = prod.imagen?.trim();

  return {
    ...prod,
    marca: prod.marca || '',
    modelo: prod.modelo || '',
    garantia: prod.garantia || '12 meses',
    precio: Number(prod.precio || 0),
    stock: Number(prod.stock || 0),
    descuento: Number(prod.descuento || 0),
    descripcion: (prod.descripcion || `Componente original · ${prod.categoria}`).trim(),
    imagen: imagen || IMAGEN_POR_CATEGORIA[prod.categoria] || FALLBACK_PRODUCT_IMG
  };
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
  return partes
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

// ============================================================================
// AUTENTICACIÓN LOCAL CON PBKDF2 SHA-256
// ============================================================================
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

  if (esAdmin && !mostrandoTienda) {
    renderizarAnaliticaAdmin();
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
      JSON.stringify({
        email: usuario.email,
        expiresAt: Date.now() + SESSION_DURATION_MS
      } satisfies SesionLocal)
    );
    usuarioActual = usuario;
    passwordInput.value = '';
    actualizarInterfazAutenticacion();
    renderizarProductos();
    renderizarProductosTienda();
    renderizarPedidos();
    renderizarAnaliticaAdmin();
    mostrarToast(
      usuario.esAdministrador
        ? 'Sesión de administrador iniciada.'
        : `¡Hola, ${usuario.nombre}! Bienvenido a TecnoMarket.`
    );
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
    if (
      typeof sesion.email !== 'string' ||
      typeof sesion.expiresAt !== 'number' ||
      sesion.expiresAt <= Date.now()
    ) {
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

// ============================================================================
// PERSISTENCIA OFFLINE, API EXTERNA USD Y SINCRONIZACIÓN CON BACKEND
// ============================================================================
function guardarCacheLocal(): void {
  localStorage.setItem('tm_productos', JSON.stringify(productos));
  localStorage.setItem('tm_promociones', JSON.stringify(promociones));
  localStorage.setItem('tm_pedidos', JSON.stringify(pedidos));
  localStorage.setItem('tm_carrito', JSON.stringify(carrito));
}

function cargarCacheLocal(): void {
  const prodGuardados = localStorage.getItem('tm_productos');
  const promoGuardadas = localStorage.getItem('tm_promociones');
  const pedGuardados = localStorage.getItem('tm_pedidos');
  const carGuardado = localStorage.getItem('tm_carrito');

  productos = prodGuardados ? (JSON.parse(prodGuardados) as Producto[]).map(normalizarProducto) : [];
  promociones = promoGuardadas ? (JSON.parse(promoGuardadas) as Promocion[]) : [];
  pedidos = pedGuardados ? (JSON.parse(pedGuardados) as Pedido[]) : [];
  carrito = carGuardado
    ? (JSON.parse(carGuardado) as ItemCarrito[]).map((i) => ({
        ...i,
        producto: normalizarProducto(i.producto)
      }))
    : [];
}

async function cargarTipoCambioUSD(): Promise<void> {
  const lbl = document.getElementById('tc-usd-label');
  try {
    const resp = await fetch('https://open.er-api.com/v6/latest/USD');
    if (resp.ok) {
      const data = (await resp.json()) as { rates?: Record<string, number> };
      if (data.rates?.PEN) tipoCambioUsd = Number(data.rates.PEN.toFixed(2));
    }
  } catch {
    // Mantiene tipoCambioUsd de respaldo (3.75)
  }
  if (lbl) lbl.textContent = `1 USD = S/ ${tipoCambioUsd.toFixed(2)}`;
}

async function sincronizarConBackend(): Promise<void> {
  const lblLatencia = document.getElementById('api-latencia');
  const lblSync = document.getElementById('diag-sync');
  const inicio = performance.now();

  try {
    const [respProd, respPro, respPed] = await Promise.all([
      fetch(`${API_BASE_URL}/api/productos`),
      fetch(`${API_BASE_URL}/api/promociones`).catch(() => null),
      fetch(`${API_BASE_URL}/api/pedidos`).catch(() => null)
    ]);

    if (respProd.ok) {
      const dataProd = (await respProd.json()) as Producto[];
      if (Array.isArray(dataProd)) {
        productos = dataProd.map(normalizarProducto);
      }
      const ms = Math.round(performance.now() - inicio);
      if (lblLatencia) lblLatencia.textContent = `${ms} ms`;
    } else if (lblLatencia) {
      lblLatencia.textContent = 'Caché';
    }

    if (respPro && respPro.ok) {
      const dataPro = (await respPro.json()) as Promocion[];
      if (Array.isArray(dataPro)) promociones = dataPro;
    }

    if (respPed && respPed.ok) {
      const dataPed = (await respPed.json()) as Pedido[];
      if (Array.isArray(dataPed)) pedidos = dataPed;
    }
  } catch {
    if (lblLatencia) lblLatencia.textContent = 'Offline';
  }

  if (lblSync) lblSync.textContent = new Date().toLocaleTimeString('es-PE');
  guardarCacheLocal();
  actualizarKPIs();
  renderizarChipsCategorias();
  renderizarProductos();
  renderizarProductosTienda();
  renderizarPromociones();
  renderizarPedidos();
  renderizarAnaliticaAdmin();
}

// ============================================================================
// CHIPS DINÁMICOS DE CATEGORÍAS Y KPIS
// ============================================================================
function renderizarChipsCategorias(): void {
  const categorias = [
    'Todas',
    ...Array.from(new Set(productos.map((p) => p.categoria))).sort((a, b) => a.localeCompare(b, 'es'))
  ];

  const contTienda = document.getElementById('store-categorias');
  if (contTienda) {
    contTienda.innerHTML = categorias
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
    contAdmin.innerHTML = categorias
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

// ============================================================================
// RENDERIZADO DE PRODUCTOS (ADMIN Y TIENDA)
// ============================================================================
function renderizarProductos(): void {
  const grid = document.getElementById('grid-productos');
  const inputBuscar = document.getElementById('input-buscar') as HTMLInputElement | null;
  if (!grid) return;

  const termino = (inputBuscar?.value || '').toLowerCase().trim();
  const filtrados = productos.filter((p) => {
    const coincideCat = categoriaSeleccionada === 'Todas' || p.categoria === categoriaSeleccionada;
    const coincideTexto = `${p.nombre} ${p.codigo} ${p.categoria} ${p.marca || ''} ${p.descripcion || ''}`
      .toLowerCase()
      .includes(termino);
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
      const precioFinal = obtenerPrecioFinal(p);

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
            <span class="product-cat">${escaparHTML(p.categoria)}${p.descuento ? ` · -${p.descuento}% OFF` : ''}</span>
          </div>
          <div>
            <div class="product-price">${formatearMoneda(precioFinal)}</div>
            <div class="card-actions">
              ${
                usuarioActual?.esAdministrador
                  ? `
                <button class="btn btn-primary" data-add="${p.id}" type="button" ${p.stock <= 0 ? 'disabled' : ''}>+ Carrito</button>
                <button class="btn btn-outline" data-edit="${p.id}" type="button" aria-label="Editar ${escaparHTML(p.nombre)}">Editar</button>
                <button class="btn btn-danger" data-del="${p.id}" type="button" aria-label="Eliminar ${escaparHTML(p.nombre)}">Borrar</button>
              `
                  : ''
              }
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

function renderizarProductosTienda(): void {
  const grid = document.getElementById('store-grid-productos');
  const inputBuscar = document.getElementById('input-store-buscar') as HTMLInputElement | null;
  if (!grid) return;

  const termino = (inputBuscar?.value || '').toLowerCase().trim();
  const filtrados = productos
    .filter((p) => {
      const coincideCat = categoriaTiendaSeleccionada === 'Todas' || p.categoria === categoriaTiendaSeleccionada;
      const coincideBusq = `${p.nombre} ${p.codigo} ${p.categoria} ${p.marca || ''} ${p.descripcion || ''}`
        .toLowerCase()
        .includes(termino);
      return coincideCat && coincideBusq;
    })
    .sort((a, b) => {
      if (ordenTienda === 'precio-asc') return obtenerPrecioFinal(a) - obtenerPrecioFinal(b);
      if (ordenTienda === 'precio-desc') return obtenerPrecioFinal(b) - obtenerPrecioFinal(a);
      if (ordenTienda === 'nombre-asc') return a.nombre.localeCompare(b.nombre, 'es');
      return a.id - b.id;
    });

  if (filtrados.length === 0) {
    grid.innerHTML =
      '<p class="store-empty">No encontramos hardware con esos filtros. Intenta otra búsqueda o categoría.</p>';
    return;
  }

  grid.innerHTML = filtrados
    .map((producto, idx) => {
      const stockClass = producto.stock <= 0 ? 'out' : producto.stock <= 5 ? 'low' : '';
      const stockLabel =
        producto.stock <= 0
          ? 'Agotado'
          : producto.stock <= 5
            ? `Últimas ${producto.stock} uds.`
            : `${producto.stock} disponibles`;
      const imgUrl = escaparHTML(producto.imagen || FALLBACK_PRODUCT_IMG);
      const precioFinal = obtenerPrecioFinal(producto);
      const tieneDesc = Number(producto.descuento || 0) > 0;

      return `
      <article class="store-product-card" style="--i:${idx}">
        <div class="store-product-media" data-quickview="${producto.id}" title="Ver detalles">
          <img src="${imgUrl}" alt="${escaparHTML(producto.nombre)}" loading="lazy" onerror="this.onerror=null;this.src='${FALLBACK_PRODUCT_IMG}';" />
          <span class="media-badge-top">${escaparHTML(producto.categoria)}${tieneDesc ? ` · -${producto.descuento}%` : ''}</span>
          <span class="media-sku">${escaparHTML(producto.codigo)}</span>
        </div>
        <div class="store-product-info">
          <h3>${escaparHTML(producto.nombre)}</h3>
          <p class="store-product-specs">${escaparHTML(producto.descripcion || producto.categoria)}</p>
          <div class="store-product-bottom">
            <div class="store-price-col">
              ${tieneDesc ? `<small style="color:#64748b;text-decoration:line-through;font-size:0.72rem;font-family:var(--font-mono);">${formatearMoneda(producto.precio)}</small>` : ''}
              <strong>${formatearMoneda(precioFinal)}</strong>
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

// ============================================================================
// MODAL DE VISTA RÁPIDA DE PRODUCTO
// ============================================================================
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

  const precioFinal = obtenerPrecioFinal(prod);
  const precioUsd = (precioFinal / tipoCambioUsd).toFixed(2);

  if (img) {
    img.src = prod.imagen || FALLBACK_PRODUCT_IMG;
    img.alt = prod.nombre;
    img.onerror = () => {
      img.src = FALLBACK_PRODUCT_IMG;
    };
  }
  if (cat) cat.textContent = prod.categoria;
  if (sku) sku.textContent = prod.codigo;
  if (nombre) nombre.textContent = prod.nombre;
  if (specs) {
    const extra = [prod.marca, prod.modelo, prod.garantia ? `Garantía ${prod.garantia}` : '']
      .filter(Boolean)
      .join(' · ');
    specs.textContent = `${prod.descripcion || 'Hardware original TecnoMarket.'}${extra ? ` (${extra})` : ''}`;
  }
  if (precio) {
    precio.textContent = `${formatearMoneda(precioFinal)} (≈ $ ${precioUsd} USD)`;
  }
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

// ============================================================================
// CRUD DE PRODUCTOS (PANEL ADMIN -> POST / PUT / DELETE)
// ============================================================================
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
  (document.getElementById('prod-specs') as HTMLInputElement).value = prod.descripcion || '';
  (document.getElementById('prod-imagen') as HTMLInputElement).value = prod.imagen || '';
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
  const descripcionInput = (document.getElementById('prod-specs') as HTMLInputElement).value.trim();
  const existente = idStr ? productos.find((p) => p.id === Number(idStr)) : undefined;

  const payload: Producto = normalizarProducto({
    id: idStr ? Number(idStr) : 0,
    codigo: (document.getElementById('prod-codigo') as HTMLInputElement).value.trim().toUpperCase(),
    nombre: (document.getElementById('prod-nombre') as HTMLInputElement).value.trim(),
    categoria,
    marca: existente?.marca || 'TecnoMarket',
    modelo: existente?.modelo || '',
    garantia: existente?.garantia || '12 meses',
    precio: Number((document.getElementById('prod-precio') as HTMLInputElement).value),
    stock: Number((document.getElementById('prod-stock') as HTMLInputElement).value),
    descuento: existente?.descuento || 0,
    imagen: imagenInput || IMAGEN_POR_CATEGORIA[categoria] || FALLBACK_PRODUCT_IMG,
    descripcion: descripcionInput
  });

  try {
    const url = idStr ? `${API_BASE_URL}/api/productos/${payload.id}` : `${API_BASE_URL}/api/productos`;
    const resp = await fetch(url, {
      method: idStr ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (resp.ok) {
      const guardado = normalizarProducto((await resp.json()) as Producto);
      if (idStr) {
        productos = productos.map((p) => (p.id === guardado.id ? guardado : p));
        mostrarToast(`Componente ${guardado.codigo} actualizado en Firestore.`);
      } else {
        productos.push(guardado);
        mostrarToast(`Componente ${guardado.codigo} creado con ID #${guardado.id}.`);
      }
    } else {
      throw new Error('Error de validación en backend');
    }
  } catch {
    const localProd = { ...payload, id: idStr ? payload.id : Date.now() };
    productos = idStr ? productos.map((p) => (p.id === localProd.id ? localProd : p)) : [localProd, ...productos];
    mostrarToast(`Guardado localmente en modo offline (${localProd.codigo}).`);
  }

  guardarCacheLocal();
  actualizarKPIs();
  renderizarChipsCategorias();
  renderizarProductos();
  renderizarProductosTienda();
  renderizarAnaliticaAdmin();
  limpiarFormulario();
}

async function eliminarProducto(id: number): Promise<void> {
  if (!usuarioActual?.esAdministrador) return;

  try {
    await fetch(`${API_BASE_URL}/api/productos/${id}`, { method: 'DELETE' });
  } catch {
    // Continúa con la eliminación local si está sin red
  }

  productos = productos.filter((p) => p.id !== id);
  guardarCacheLocal();
  actualizarKPIs();
  renderizarChipsCategorias();
  renderizarProductos();
  renderizarProductosTienda();
  renderizarAnaliticaAdmin();
  mostrarToast('Componente eliminado del inventario.');
}

// ============================================================================
// CARRITO, COMPROBANTE PDF, PEDIDOS Y SEGUIMIENTO PÚBLICO
// ============================================================================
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
  const prodActual = productos.find((p) => p.id === id) || item.producto;
  const nueva = item.cantidad + delta;
  if (nueva <= 0) {
    carrito = carrito.filter((i) => i.producto.id !== id);
  } else if (nueva <= prodActual.stock) {
    item.cantidad = nueva;
  } else {
    mostrarToast(`Stock máximo alcanzado (${prodActual.stock} uds.).`);
  }
  guardarCacheLocal();
  renderizarCarrito();
}

function renderizarCarrito(animarBadge = false): void {
  const contenedor = document.getElementById('carrito-items');
  const contador = document.getElementById('carrito-contador');
  const totalEl = document.getElementById('carrito-total');

  const totalItems = carrito.reduce((acc, i) => acc + i.cantidad, 0);
  const montoTotal = carrito.reduce((acc, i) => acc + obtenerPrecioFinal(i.producto) * i.cantidad, 0);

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
    .map((item) => {
      const unitFinal = obtenerPrecioFinal(item.producto);
      return `
      <div class="cart-item">
        <img class="cart-thumb" src="${escaparHTML(item.producto.imagen || FALLBACK_PRODUCT_IMG)}" alt="${escaparHTML(item.producto.nombre)}" onerror="this.onerror=null;this.src='${FALLBACK_PRODUCT_IMG}';" />
        <div class="cart-item-info">
          <strong>${escaparHTML(item.producto.nombre)}</strong>
          <span class="cart-item-unit">${formatearMoneda(unitFinal)} c/u</span>
          <div class="cart-qty">
            <button class="qty-btn" type="button" data-qty-dec="${item.producto.id}" aria-label="Reducir cantidad">−</button>
            <span>${item.cantidad}</span>
            <button class="qty-btn" type="button" data-qty-inc="${item.producto.id}" aria-label="Aumentar cantidad">+</button>
          </div>
        </div>
        <div class="cart-item-right">
          <strong class="cart-subtotal">${formatearMoneda(item.cantidad * unitFinal)}</strong>
          <button class="cart-remove" type="button" data-qty-rem="${item.producto.id}">Quitar</button>
        </div>
      </div>`;
    })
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

function descargarComprobantePDF(pedido: Pedido): void {
  const win = window as unknown as { jspdf?: { jsPDF: new () => JsPDFInstance } };
  if (!win.jspdf?.jsPDF) {
    mostrarToast('No se cargó la librería PDF. Verifica tu conexión a Internet.');
    return;
  }
  const doc = new win.jspdf.jsPDF();
  doc.setFontSize(18);
  doc.text('TECNOMARKET - COMPROBANTE DE PEDIDO', 14, 20);
  doc.setFontSize(10);
  doc.text(`Código de seguimiento: ${pedido.codigoSeguimiento || `PED-${pedido.id}`}`, 14, 30);
  doc.text(`Fecha: ${pedido.fecha}`, 14, 36);
  doc.text(`Método de pago: ${pedido.metodoPago || 'Yape / Plin'}`, 14, 42);
  doc.text(`Cliente: ${pedido.cliente}`, 14, 48);
  doc.text(`DNI/RUC: ${pedido.documento?.trim() || 'No indicado'}`, 14, 54);
  doc.line(14, 58, 196, 58);

  let y = 66;
  (pedido.items || []).forEach((it) => {
    doc.text(`${it.cantidad}x ${it.nombre.slice(0, 48)}`, 14, y);
    doc.text(`S/ ${Number(it.subtotal).toFixed(2)}`, 166, y);
    y += 7;
  });

  doc.line(14, y + 2, 196, y + 2);
  y += 10;
  if (pedido.subtotal !== undefined && pedido.igv !== undefined) {
    doc.text(`Subtotal: S/ ${Number(pedido.subtotal).toFixed(2)}`, 140, y);
    y += 6;
    doc.text(`IGV (18%): S/ ${Number(pedido.igv).toFixed(2)}`, 140, y);
    y += 7;
  }
  doc.setFontSize(12);
  doc.text(
    `TOTAL: S/ ${Number(pedido.total).toFixed(2)} (USD ${(Number(pedido.total) / tipoCambioUsd).toFixed(2)})`,
    102,
    y
  );
  doc.save(`${pedido.codigoSeguimiento || `Pedido-${pedido.id}`}.pdf`);
}

async function procesarPedido(): Promise<void> {
  if (carrito.length === 0) {
    mostrarToast('Agrega al menos un componente al carrito.');
    return;
  }

  const btnProcesar = document.getElementById('btn-procesar-pedido') as HTMLButtonElement | null;
  const cliente =
    (document.getElementById('cliente-nombre') as HTMLInputElement | null)?.value.trim() ||
    usuarioActual?.nombre ||
    'Cliente TecnoMarket';
  const documento = (document.getElementById('cliente-doc') as HTMLInputElement | null)?.value.trim() || '';
  if (!/^(?:[0-9]{8}|[0-9]{11})$/.test(documento)) {
    mostrarToast('Ingresa un DNI válido de 8 dígitos o un RUC de 11 dígitos.');
    return;
  }

  const metodoPago =
    (document.getElementById('cliente-pago') as HTMLSelectElement | null)?.value || 'Yape / Plin';

  const body = {
    cliente,
    documento,
    metodoPago,
    items: carrito.map((i) => ({ productoId: i.producto.id, cantidad: i.cantidad }))
  };

  if (btnProcesar) {
    btnProcesar.disabled = true;
    btnProcesar.textContent = 'Procesando...';
  }

  try {
    const resp = await fetch(`${API_BASE_URL}/api/pedidos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });

    const data = (await resp.json()) as Pedido & { mensaje?: string };
    if (!resp.ok) {
      mostrarToast(data.mensaje || 'No se pudo procesar el pedido.');
      return;
    }

    carrito = [];
    guardarCacheLocal();
    renderizarCarrito();
    document.getElementById('modal-carrito')?.classList.remove('open');

    const inputSeg = document.getElementById('input-codigo-seguimiento') as HTMLInputElement | null;
    if (inputSeg && data.codigoSeguimiento) inputSeg.value = data.codigoSeguimiento;

    mostrarToast(`Pedido ${data.codigoSeguimiento} confirmado.`);
    if (window.confirm('¿Deseas descargar el comprobante PDF de este pedido?')) {
      descargarComprobantePDF(data);
    }
    await sincronizarConBackend();
  } catch {
    mostrarToast('No se pudo conectar con el servidor para registrar el pedido. Verifica que la API esté activa.');
  } finally {
    if (btnProcesar) {
      btnProcesar.disabled = false;
      btnProcesar.textContent = 'Emitir Pedido';
    }
  }
}

async function consultarSeguimiento(e: Event): Promise<void> {
  e.preventDefault();
  const input = document.getElementById('input-codigo-seguimiento') as HTMLInputElement | null;
  const cont = document.getElementById('resultado-seguimiento');
  if (!input || !cont) return;

  const codigo = input.value.trim().toUpperCase();
  if (!codigo) return;

  cont.classList.remove('hidden');
  cont.innerHTML = '<p style="color:#94a3b8;">Buscando estado del pedido...</p>';

  try {
    const resp = await fetch(`${API_BASE_URL}/api/seguimiento/${encodeURIComponent(codigo)}`);
    if (!resp.ok) {
      cont.innerHTML = `<p style="color:#fca5a5;">No encontramos ningún pedido con el código <strong>${escaparHTML(codigo)}</strong>.</p>`;
      return;
    }

    const p = (await resp.json()) as Pedido;
    const pasos = ['Pendiente', 'Pagado', 'En Preparación', 'Listo para Recojo', 'Entregado'];
    const esCancelado = p.estado === 'Cancelado';
    const idxActual = Math.max(0, pasos.indexOf(p.estado));
    const progreso = esCancelado ? 100 : Math.round(((idxActual + 1) / pasos.length) * 100);
    const colorBarra = esCancelado
      ? '#ef4444'
      : 'linear-gradient(90deg, #0ea5e9, #10b981)';
    const msgWa = encodeURIComponent(
      `Hola TecnoMarket, consulto por mi pedido ${p.codigoSeguimiento || p.id} (Total: S/ ${Number(p.total).toFixed(2)}).`
    );

    cont.innerHTML = `
      <div class="order-item" style="display:block;">
        <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.75rem;">
          <div>
            <strong>${escaparHTML(p.codigoSeguimiento || `PED-${p.id}`)} · ${escaparHTML(p.cliente)}</strong>
            <div style="font-size:0.78rem;color:#94a3b8;">${escaparHTML(p.fecha)} · ${escaparHTML(p.metodoPago || 'Yape / Plin')}</div>
          </div>
          <span class="brand-tag">${escaparHTML(p.estado)}</span>
        </div>
        <div style="height:8px;background:#060a13;border-radius:999px;overflow:hidden;margin-bottom:0.85rem;">
          <div style="width:${progreso}%;height:100%;background:${colorBarra};transition:width 0.4s ease;"></div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.6rem;">
          <strong style="color:#38bdf8;font-family:var(--font-mono);">Total: ${formatearMoneda(p.total)} (≈ $ ${(Number(p.total) / tipoCambioUsd).toFixed(2)} USD)</strong>
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap;">
            <button id="btn-seg-pdf" class="btn btn-outline" type="button">Descargar PDF</button>
            <a class="btn btn-install" target="_blank" rel="noopener" href="https://wa.me/${WHATSAPP_PHONE}?text=${msgWa}">WhatsApp</a>
          </div>
        </div>
      </div>`;

    document.getElementById('btn-seg-pdf')?.addEventListener('click', () => descargarComprobantePDF(p));
  } catch {
    cont.innerHTML = '<p style="color:#fca5a5;">No se pudo conectar con el servidor. Verifica tu conexión.</p>';
  }
}

// ============================================================================
// PROMOCIONES, HISTORIAL DE PEDIDOS Y ANALÍTICA ADMIN (CHART.JS)
// ============================================================================
function renderizarPromociones(): void {
  const gridAdmin = document.getElementById('grid-promociones');
  const stripTienda = document.getElementById('store-promos-strip');

  if (gridAdmin) {
    gridAdmin.innerHTML =
      promociones.length === 0
        ? '<p class="store-empty">No hay promociones activas en este momento.</p>'
        : promociones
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
    .map((pe) => {
      const cantItems = (pe.items || []).reduce((acc, it) => acc + it.cantidad, 0);
      const opcionesEstado = ESTADOS_PEDIDO.map(
        (est) => `<option value="${est}" ${pe.estado === est ? 'selected' : ''}>${est}</option>`
      ).join('');

      return `
      <div class="order-item">
        <div>
          <strong>${escaparHTML(pe.codigoSeguimiento || `Pedido #${pe.id}`)} · ${escaparHTML(pe.cliente)}</strong>
          <div style="font-size:0.78rem; color:#94a3b8; margin-top:0.2rem;">
            ${escaparHTML(pe.fecha)} · ${cantItems > 0 ? `${cantItems} uds. · ` : ''}${escaparHTML(pe.metodoPago || 'Yape / Plin')}
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:0.65rem;flex-wrap:wrap;">
          <strong style="font-family:var(--font-mono); color:#38bdf8; font-size:1.05rem;">${formatearMoneda(pe.total)}</strong>
          ${
            usuarioActual?.esAdministrador
              ? `<select class="store-sort" data-estado-id="${pe.id}" aria-label="Cambiar estado del pedido">${opcionesEstado}</select>`
              : `<span class="brand-tag">${escaparHTML(pe.estado)}</span>`
          }
          <button class="btn btn-outline" data-pdf-id="${pe.id}" type="button">PDF</button>
        </div>
      </div>`;
    })
    .join('');

  lista.querySelectorAll('[data-estado-id]').forEach((selectEl) => {
    selectEl.addEventListener('change', async () => {
      const sel = selectEl as HTMLSelectElement;
      const id = Number(sel.getAttribute('data-estado-id'));
      const nuevoEstado = sel.value;

      try {
        const resp = await fetch(`${API_BASE_URL}/api/pedidos/${id}/estado`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ estado: nuevoEstado })
        });
        if (resp.ok) {
          pedidos = pedidos.map((p) => (p.id === id ? { ...p, estado: nuevoEstado } : p));
          guardarCacheLocal();
          mostrarToast(`Pedido actualizado a "${nuevoEstado}".`);
        } else {
          mostrarToast('No se pudo actualizar el estado en el servidor.');
        }
      } catch {
        mostrarToast('Sin conexión para actualizar el estado del pedido.');
      }
    });
  });

  lista.querySelectorAll('[data-pdf-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = Number(btn.getAttribute('data-pdf-id'));
      const ped = pedidos.find((p) => p.id === id);
      if (ped) descargarComprobantePDF(ped);
    });
  });
}

function renderizarAnaliticaAdmin(): void {
  const contAlertas = document.getElementById('lista-alertas-stock');
  const badgeAlertas = document.getElementById('badge-alertas-stock');
  const criticos = productos.filter((p) => p.stock <= 5).sort((a, b) => a.stock - b.stock);

  if (badgeAlertas) badgeAlertas.textContent = `${criticos.length} alertas`;
  if (contAlertas) {
    contAlertas.innerHTML =
      criticos.length === 0
        ? '<p style="color:#34d399;font-size:0.85rem;">Todo el inventario cuenta con stock saludable.</p>'
        : criticos
            .slice(0, 5)
            .map(
              (p) => `
          <div class="order-item" style="padding:0.65rem 0.85rem;">
            <div>
              <strong style="font-size:0.84rem;">${escaparHTML(p.nombre)}</strong>
              <div style="font-size:0.72rem;color:#94a3b8;">${escaparHTML(p.codigo)} · ${escaparHTML(p.categoria)}</div>
            </div>
            <span class="stock-tag ${p.stock === 0 ? 'out' : 'low'}">${p.stock} uds.</span>
          </div>`
            )
            .join('');
  }

  const canvas = document.getElementById('chart-categorias') as HTMLCanvasElement | null;
  const win = window as unknown as { Chart?: new (ctx: HTMLCanvasElement, cfg: unknown) => ChartInstance };
  if (!canvas || !win.Chart || productos.length === 0) return;

  const mapa = new Map<string, number>();
  productos.forEach((p) => mapa.set(p.categoria, (mapa.get(p.categoria) || 0) + p.precio * p.stock));
  const entradas = Array.from(mapa.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 7);

  if (chartCategorias) {
    chartCategorias.destroy();
    chartCategorias = null;
  }

  chartCategorias = new win.Chart(canvas, {
    type: 'bar',
    data: {
      labels: entradas.map((e) => e[0]),
      datasets: [
        {
          label: 'Valor en S/',
          data: entradas.map((e) => Math.round(e[1])),
          backgroundColor: '#0ea5e9',
          borderRadius: 6
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: '#94a3b8', font: { size: 11 } }, grid: { display: false } },
        y: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(148,163,184,0.12)' } }
      }
    }
  });
}

// ============================================================================
// CONFIGURACIÓN PWA Y SERVICE WORKER
// ============================================================================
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

// ============================================================================
// INICIALIZACIÓN PRINCIPAL
// ============================================================================
function inicializarApp(): void {
  cargarCacheLocal();
  actualizarKPIs();
  renderizarChipsCategorias();
  renderizarProductos();
  renderizarProductosTienda();
  renderizarPromociones();
  renderizarPedidos();
  renderizarCarrito();
  renderizarAnaliticaAdmin();
  configurarPWA();
  cargarTipoCambioUSD();
  sincronizarConBackend();

  document.getElementById('form-producto')?.addEventListener('submit', guardarProducto);
  document.getElementById('prod-imagen')?.addEventListener('input', (e) => {
    actualizarVistaPreviaImagen((e.target as HTMLInputElement).value);
  });
  document.getElementById('form-auth')?.addEventListener('submit', procesarAutenticacion);
  document.getElementById('form-seguimiento')?.addEventListener('submit', consultarSeguimiento);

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

  document.getElementById('btn-cancelar-edicion')?.addEventListener('click', limpiarFormulario);
  document.getElementById('input-buscar')?.addEventListener('input', renderizarProductos);
  document.getElementById('btn-sincronizar')?.addEventListener('click', () => {
    mostrarToast('Sincronizando con Render y Firestore...');
    sincronizarConBackend();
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

  // Modal de vista rápida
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

  // Drawer de carrito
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