import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icono } from '../marco/icono';
import { PLANES } from '../negocios/alta/alta-negocio';
import { BotonTema } from '../tema/boton-tema';

/** Página pública de presentación. Quien ya ingresó va directo a su Dashboard. */
@Component({
  selector: 'app-inicio',
  imports: [BotonTema, Icono, RouterLink],
  templateUrl: './inicio.html',
  styleUrl: './inicio.scss',
})
export class InicioPage {
  readonly planes = PLANES;

  readonly funciones = [
    {
      icono: 'camara',
      titulo: 'Facturas con una foto',
      texto: 'Subí la foto o el PDF: Scandalo lee el proveedor, los productos y los precios.',
    },
    {
      icono: 'insumos',
      titulo: 'Insumos siempre al día',
      texto: 'Cada factura que confirmás actualiza el costo del insumo y guarda su historial.',
    },
    {
      icono: 'menu',
      titulo: 'El costo real de cada plato',
      texto: 'Armá la receta y mirá cuánto te cuesta la porción, con el desperdicio incluido.',
    },
    {
      icono: 'precio',
      titulo: 'Precio sugerido y margen',
      texto: 'Elegí el margen que buscás y compará el precio sugerido con el de tu carta.',
    },
    {
      icono: 'subir',
      titulo: 'Importá tu carta',
      texto: 'Con una foto o un PDF de tu menú, cargás los platos y sus precios de una vez.',
    },
    {
      icono: 'local',
      titulo: 'Todos tus locales',
      texto: 'Con la misma cuenta manejás varios negocios, cada uno con sus datos por separado.',
    },
  ];

  readonly pasos = [
    {
      titulo: 'Subí tus facturas',
      texto: 'Sacales una foto con el celular o cargá el PDF. Revisás lo leído y lo confirmás.',
    },
    {
      titulo: 'Armá tus platos',
      texto: 'Decí qué lleva cada receta y cuántas porciones rinde.',
    },
    {
      titulo: 'Decidí tus precios',
      texto:
        'Mirá el costo, el margen y el precio sugerido. Cuando cambia un insumo, se recalculan.',
    },
  ];

  readonly preguntas = [
    {
      pregunta: '¿Tengo que instalar algo?',
      respuesta:
        'No. Scandalo se usa desde el navegador, en la computadora o en el celular, y las fotos se sacan con la cámara del teléfono.',
    },
    {
      pregunta: '¿Qué archivos puedo subir?',
      respuesta: 'Fotos JPG o PNG y archivos PDF de hasta 10 MB, hasta 10 por carga.',
    },
    {
      pregunta: '¿Y si la lectura se equivoca?',
      respuesta:
        'Ningún precio cambia hasta que revisás y confirmás el comprobante. Lo que se leyó con dudas aparece marcado y se puede corregir. También podés cargarlo a mano.',
    },
    {
      pregunta: '¿Qué pasa con mis facturas?',
      respuesta:
        'Las ven solo los usuarios de tu negocio. A la inteligencia artificial le llega únicamente el texto leído, nunca la imagen ni los datos de tu cuenta.',
    },
    {
      pregunta: '¿Cómo se paga?',
      respuesta: 'El pago de la suscripción se gestiona fuera de la aplicación.',
    },
  ];
}
