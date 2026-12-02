declare const API_BASE_URL = "https://tecnomarket-vy27.onrender.com";
declare const ADMIN_EMAIL = "admin@gmail.com";
declare const SESSION_DURATION_MS: number;
declare const ACCOUNTS_STORAGE_KEY = "tm_local_accounts_v1";
declare const SESSION_STORAGE_KEY = "tm_local_session_v1";
declare const PASSWORD_HASH_ITERATIONS = 210000;
declare const firebaseConfig: {
    apiKey: string;
    authDomain: string;
    projectId: string;
    storageBucket: string;
    messagingSenderId: string;
    appId: string;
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
    readonly userChoice: Promise<{
        outcome: 'accepted' | 'dismissed';
        platform: string;
    }>;
    prompt(): Promise<void>;
}
declare const FALLBACK_PRODUCT_IMG: string;
declare const SEED_PROMOCIONES: Promocion[];
declare let productos: Producto[];
declare let promociones: Promocion[];
declare let pedidos: Pedido[];
declare let carrito: ItemCarrito[];
declare let categoriaSeleccionada: string;
declare let categoriaTiendaSeleccionada: string;
declare let ordenTienda: string;
declare let usuarioActual: UsuarioActual | null;
declare let modoAutenticacion: 'login' | 'register';
declare let deferredInstallPrompt: BeforeInstallPromptEvent | null;
declare let productoModalActualId: number | null;
declare function formatearMoneda(monto: number): string;
declare function mostrarToast(mensaje: string): void;
declare function escaparHTML(valor: string): string;
declare function obtenerIniciales(nombre: string): string;
declare function obtenerCuentasLocales(): CuentaLocal[];
declare function convertirHexadecimal(bytes: Uint8Array): string;
declare function calcularHashContrasena(contrasena: string, salt: Uint8Array): Promise<string>;
declare function clasificarUsuario(cuenta: CuentaLocal): UsuarioActual;
declare function actualizarInterfazAutenticacion(): void;
declare function mostrarErrorAutenticacion(mensaje: string): void;
declare function actualizarModoAutenticacion(modo: 'login' | 'register'): void;
declare function procesarAutenticacion(evento: Event): Promise<void>;
declare function restaurarSesionLocal(): void;
declare function cerrarSesionLocal(): void;
declare function guardarCacheLocal(): void;
declare function normalizarProducto(prod: Producto): Producto;
declare function mensajeErrorApi(respuesta: Response, operacion: string): Promise<string>;
declare function cargarCacheLocal(): void;
declare function renderizarChipsCategorias(): void;
declare function sincronizarConBackend(): Promise<void>;
declare function actualizarKPIs(): void;
declare function renderizarProductos(): void;
declare function renderizarProductosTienda(): void;
declare function abrirVistaRapida(id: number): void;
declare function cerrarVistaRapida(): void;
declare function actualizarVistaPreviaImagen(url: string): void;
declare function cargarProductoEnFormulario(id: number): void;
declare function limpiarFormulario(): void;
declare function guardarProducto(e: Event): Promise<void>;
declare function eliminarProducto(id: number): Promise<void>;
declare function agregarAlCarrito(id: number): void;
declare function cambiarCantidadCarrito(id: number, delta: number): void;
declare function renderizarCarrito(animarBadge?: boolean): void;
declare function procesarPedido(): void;
declare function renderizarPromociones(): void;
declare function renderizarPedidos(): void;
declare function configurarPWA(): void;
declare function inicializarApp(): void;
//# sourceMappingURL=app.d.ts.map