import { CanActivateFn, Routes } from '@angular/router';
import { AccesoPage } from './acceso/acceso';
import { conAcceso, sinAcceso } from './acceso/guardas';
import { AceptarDocumentosPage } from './cuenta/aceptar/aceptar-documentos';
import { IngresoGooglePage } from './cuenta/google/ingreso-google';
import { IngresarPage } from './cuenta/ingresar/ingresar';
import { NuevaContrasenaPage } from './cuenta/nueva-contrasena/nueva-contrasena';
import { RecuperarPage } from './cuenta/recuperar/recuperar';
import { RegistroPage } from './cuenta/registro/registro';
import { EstadoPage } from './estado/estado';
import { DocumentoLegalPage } from './legal/documento-legal';
import { MarcoPage } from './marco/marco';
import { AltaNegocioPage } from './negocios/alta/alta-negocio';
import type { RevisarPage } from './facturas/revisar';
import type { EscandalloPage } from './menu/escandallo';
import type { ImportarPage } from './menu/importar';
import type { VentasPage } from './menu/ventas';
import type { PedidoPage } from './proveedores/pedido';
import { ElegirNegocioPage } from './negocios/elegir/elegir-negocio';
import {
  conDueno,
  conEscandallo,
  conGestion,
  conNegocio,
  conNegocios,
  conReceta,
  conSesionYNegocios,
  sinNegocio,
} from './negocios/guardas';
import { conInvitacion } from './negocios/invitacion/servicio-invitacion';
import { SinServicioPage } from './negocios/sin-servicio';
import { PerfilPage } from './perfil/perfil';
import { conSesion, sinSesion } from './sesion/guardas';

const escandallo = (path: string, titulo: string, guarda: CanActivateFn) => ({
  path,
  loadComponent: () => import('./menu/escandallo').then((m) => m.EscandalloPage),
  canActivate: [guarda],
  canDeactivate: [(pagina: EscandalloPage) => pagina.puedeSalir()],
  title: `Scandalo · ${titulo}`,
});

const pedido = (path: string, titulo: string) => ({
  path,
  loadComponent: () => import('./proveedores/pedido').then((m) => m.PedidoPage),
  canActivate: [conGestion],
  canDeactivate: [(pagina: PedidoPage) => pagina.puedeSalir()],
  title: `Scandalo · ${titulo}`,
});

export const routes: Routes = [
  // Fuera de la puerta: páginas informativas y regresos de un correo o de Google, que el backend controla.
  {
    path: 'nueva-contrasena',
    component: NuevaContrasenaPage,
    title: 'Scandalo · Creá una contraseña nueva',
  },
  { path: 'sin-servicio', component: SinServicioPage, title: 'Scandalo' },
  { path: 'ingreso-google', component: IngresoGooglePage, title: 'Scandalo · Ingresá' },
  {
    path: 'terminos',
    component: DocumentoLegalPage,
    title: 'Scandalo · Términos y Condiciones',
    data: { titulo: 'Términos y Condiciones' },
  },
  {
    path: 'privacidad',
    component: DocumentoLegalPage,
    title: 'Scandalo · Política de Privacidad',
    data: { titulo: 'Política de Privacidad' },
  },
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./inicio/inicio').then((m) => m.InicioPage),
    canActivate: [sinSesion],
    title: 'Scandalo · Costos y márgenes de tus platos',
  },
  { path: 'estado', component: EstadoPage, title: 'Scandalo · Estado' },
  {
    path: 'acceso',
    component: AccesoPage,
    canActivate: [sinAcceso],
    title: 'Scandalo · Acceso de desarrolladores',
  },
  // Fuera del grupo de la puerta: la clave del enlace se guarda antes de cualquier desvío.
  {
    path: 'invitacion',
    loadComponent: () => import('./negocios/invitacion/invitacion').then((m) => m.InvitacionPage),
    canActivate: [conInvitacion, conAcceso],
    title: 'Scandalo · Invitación',
  },
  {
    path: '',
    canActivate: [conAcceso],
    runGuardsAndResolvers: 'always',
    children: [
      {
        path: 'registro',
        component: RegistroPage,
        canActivate: [sinSesion],
        title: 'Scandalo · Creá tu cuenta',
      },
      {
        path: 'recuperar',
        component: RecuperarPage,
        canActivate: [sinSesion],
        title: 'Scandalo · Recuperá tu contraseña',
      },
      {
        path: 'ingresar',
        component: IngresarPage,
        canActivate: [sinSesion],
        title: 'Scandalo · Ingresá',
      },
      {
        path: 'aceptar-documentos',
        component: AceptarDocumentosPage,
        canActivate: [conSesion],
        title: 'Scandalo · Un paso más',
      },
      {
        path: 'alta-negocio',
        component: AltaNegocioPage,
        canActivate: [sinNegocio],
        title: 'Scandalo · Datos del negocio',
      },
      {
        path: 'elegir-negocio',
        component: ElegirNegocioPage,
        canActivate: [conNegocios],
        title: 'Scandalo · Elegí el negocio',
      },
      {
        path: 'agregar-negocio',
        component: AltaNegocioPage,
        canActivate: [conNegocios],
        title: 'Scandalo · Agregá un negocio',
        data: { agregar: true },
      },
      {
        path: 'perfil',
        component: MarcoPage,
        canActivate: [conSesionYNegocios],
        children: [{ path: '', component: PerfilPage, title: 'Scandalo · Mi perfil' }],
      },
      {
        path: '',
        component: MarcoPage,
        canActivate: [conNegocio],
        // Si le quitan el acceso, la lista de negocios se vuelve a pedir (CU-05).
        runGuardsAndResolvers: 'always',
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
          {
            path: 'dashboard',
            loadComponent: () => import('./dashboard/dashboard').then((m) => m.DashboardPage),
            canActivate: [conGestion],
            title: 'Scandalo · Dashboard',
          },
          {
            path: 'insumos',
            loadComponent: () => import('./insumos/insumos').then((m) => m.InsumosPage),
            title: 'Scandalo · Insumos',
          },
          {
            path: 'insumos/:id',
            loadComponent: () => import('./insumos/historial').then((m) => m.HistorialPage),
            title: 'Scandalo · Historial de precios',
          },
          {
            path: 'proveedores',
            loadComponent: () => import('./proveedores/proveedores').then((m) => m.ProveedoresPage),
            canActivate: [conGestion],
            title: 'Scandalo · Proveedores',
          },
          {
            path: 'menu',
            loadComponent: () => import('./menu/menu').then((m) => m.MenuPage),
            title: 'Scandalo · Menú',
          },
          escandallo('menu/nuevo', 'Nuevo plato', conGestion),
          {
            path: 'menu/importar',
            loadComponent: () => import('./menu/importar').then((m) => m.ImportarPage),
            canActivate: [conDueno],
            canDeactivate: [(pagina: ImportarPage) => pagina.puedeSalir()],
            title: 'Scandalo · Importar carta',
          },
          {
            path: 'menu/ventas',
            loadComponent: () => import('./menu/ventas').then((m) => m.VentasPage),
            canActivate: [conGestion],
            canDeactivate: [(pagina: VentasPage) => pagina.puedeSalir()],
            title: 'Scandalo · Ventas del día',
          },
          escandallo('menu/:id', 'Escandallo', conEscandallo),
          pedido('proveedores/pedidos/nuevo', 'Nuevo pedido'),
          pedido('proveedores/pedidos/:id', 'Pedido'),
          {
            path: 'menu/:id/receta',
            loadComponent: () => import('./menu/receta').then((m) => m.RecetaPage),
            canActivate: [conReceta],
            title: 'Scandalo · Receta',
          },
          {
            path: 'facturas',
            loadComponent: () => import('./facturas/facturas').then((m) => m.FacturasPage),
            canActivate: [conGestion],
            title: 'Scandalo · Facturas',
          },
          {
            path: 'facturas/nueva',
            loadComponent: () => import('./facturas/revisar').then((m) => m.RevisarPage),
            canActivate: [conGestion],
            canDeactivate: [(pagina: RevisarPage) => pagina.puedeSalir()],
            title: 'Scandalo · Cargar a mano',
          },
          {
            path: 'facturas/:id',
            loadComponent: () => import('./facturas/detalle').then((m) => m.DetallePage),
            canActivate: [conGestion],
            title: 'Scandalo · Comprobante',
          },
          {
            path: 'facturas/:id/revisar',
            loadComponent: () => import('./facturas/revisar').then((m) => m.RevisarPage),
            canActivate: [conGestion],
            canDeactivate: [(pagina: RevisarPage) => pagina.puedeSalir()],
            title: 'Scandalo · Revisar comprobante',
          },
          {
            path: 'negocio',
            loadComponent: () =>
              import('./negocios/configuracion/configuracion').then((m) => m.ConfiguracionPage),
            canActivate: [conDueno],
            children: [
              { path: '', pathMatch: 'full', redirectTo: 'datos' },
              {
                path: 'datos',
                loadComponent: () =>
                  import('./negocios/configuracion/datos').then((m) => m.DatosPage),
                title: 'Scandalo · Datos del negocio',
              },
              {
                path: 'usuarios',
                loadComponent: () =>
                  import('./negocios/usuarios/usuarios').then((m) => m.UsuariosPage),
                title: 'Scandalo · Usuarios del negocio',
              },
              {
                path: 'plan',
                loadComponent: () =>
                  import('./negocios/configuracion/plan').then((m) => m.PlanPage),
                title: 'Scandalo · Plan del negocio',
              },
            ],
          },
          {
            path: 'reportes',
            loadComponent: () => import('./alertas/alertas').then((m) => m.AlertasPage),
            canActivate: [conGestion],
            title: 'Scandalo · Reportes y alertas',
          },
          {
            path: 'reportes/:tipo',
            loadComponent: () => import('./reportes/reportes').then((m) => m.ReportesPage),
            canActivate: [conGestion],
            title: 'Scandalo · Reportes',
          },
        ],
      },
      { path: '**', redirectTo: 'dashboard' },
    ],
  },
];
