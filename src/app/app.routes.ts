import { Routes } from '@angular/router';
import { EstadoPage } from './estado/estado';

export const routes: Routes = [
  { path: '', component: EstadoPage, title: 'Scandalo · Estado' },
  { path: '**', redirectTo: '' },
];
