import { Routes } from '@angular/router';
import { IngresarPage } from './cuenta/ingresar/ingresar';
import { RegistroPage } from './cuenta/registro/registro';
import { EstadoPage } from './estado/estado';
import { DocumentoLegalPage } from './legal/documento-legal';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'ingresar' },
  { path: 'registro', component: RegistroPage, title: 'Scandalo · Creá tu cuenta' },
  { path: 'ingresar', component: IngresarPage, title: 'Scandalo · Ingresá' },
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
  { path: '**', redirectTo: 'ingresar' },
];
