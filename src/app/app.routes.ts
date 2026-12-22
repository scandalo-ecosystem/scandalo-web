import { Routes } from '@angular/router';
import { IngresarPage } from './cuenta/ingresar/ingresar';
import { RegistroPage } from './cuenta/registro/registro';
import { EstadoPage } from './estado/estado';
import { InicioPage } from './inicio/inicio';
import { DocumentoLegalPage } from './legal/documento-legal';
import { conSesion, sinSesion } from './sesion/guardas';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'inicio' },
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
  { path: 'inicio', component: InicioPage, canActivate: [conSesion], title: 'Scandalo' },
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
  { path: '**', redirectTo: 'inicio' },
];
