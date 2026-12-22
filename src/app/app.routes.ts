import { Routes } from '@angular/router';
import { IngresarPage } from './cuenta/ingresar/ingresar';
import { RegistroPage } from './cuenta/registro/registro';
import { DashboardPage } from './dashboard/dashboard';
import { ProximamentePage } from './dashboard/proximamente';
import { EstadoPage } from './estado/estado';
import { DocumentoLegalPage } from './legal/documento-legal';
import { MarcoPage } from './marco/marco';
import { AltaNegocioPage } from './negocios/alta/alta-negocio';
import { conNegocio, sinNegocio } from './negocios/guardas';
import { sinSesion } from './sesion/guardas';

const proximamente = (path: string, titulo: string) => ({
  path,
  component: ProximamentePage,
  title: `Scandalo · ${titulo}`,
  data: { titulo },
});

export const routes: Routes = [
  {
    path: 'registro',
    component: RegistroPage,
    canActivate: [sinSesion],
    title: 'Scandalo · Creá tu cuenta',
  },
  {
    path: 'ingresar',
    component: IngresarPage,
    canActivate: [sinSesion],
    title: 'Scandalo · Ingresá',
  },
  {
    path: 'alta-negocio',
    component: AltaNegocioPage,
    canActivate: [sinNegocio],
    title: 'Scandalo · Datos del negocio',
  },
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
  { path: 'estado', component: EstadoPage, title: 'Scandalo · Estado' },
  {
    path: '',
    component: MarcoPage,
    canActivate: [conNegocio],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', component: DashboardPage, title: 'Scandalo · Dashboard' },
      proximamente('insumos', 'Insumos'),
      proximamente('proveedores', 'Proveedores'),
      proximamente('menu', 'Menú'),
      proximamente('facturas', 'Facturas'),
      proximamente('reportes', 'Reportes y alertas'),
    ],
  },
  { path: '**', redirectTo: 'dashboard' },
];
