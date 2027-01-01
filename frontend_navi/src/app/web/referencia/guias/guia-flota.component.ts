import { Component } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { barChartOutline, phonePortraitOutline, settingsOutline } from 'ionicons/icons';

/**
 * Cuerpo de la guía de operación: qué módulos usa cada equipo, cómo se mueve un viaje retrasado entre ellos
 * y una captura real del resumen de Gerencia.
 */
@Component({
  selector: 'app-guia-flota',
  imports: [IonIcon],
  templateUrl: './guia-flota.component.html',
  styleUrl: './guia-flota.component.scss',
})
export class GuiaFlotaComponent {
  readonly teams = [
    { name: 'Operación', tool: 'App móvil', icon: phonePortraitOutline, tone: 'accent',
      text: 'Registra lo que pasa en el muelle durante el turno.',
      modules: ['Inicio de turno', 'Escáner de contenedor', 'Reporte de averías', 'Precintos rotos con foto'] },
    { name: 'Gerencia', tool: 'Panel web', icon: barChartOutline, tone: 'action',
      text: 'Sigue la operación y decide con los indicadores.',
      modules: ['Resumen operativo', 'Mis tableros', 'Flota', 'Cargas', 'Incidentes', 'Alertas', 'Reportes'] },
    { name: 'Administración', tool: 'Panel web', icon: settingsOutline, tone: 'success',
      text: 'Mantiene los datos que usan los demás.',
      modules: ['Viajes', 'Buques', 'Puertos', 'Mantenimientos', 'Usuarios y roles', 'Cotizaciones', 'Auditoría'] },
  ];

  readonly muelle = [
    { titulo: 'Escanea y listo', texto: 'Apunta al código del contenedor y la app muestra a qué viaje pertenece.' },
    { titulo: 'Funciona sin señal', texto: 'La inspección se guarda en el teléfono y se envía sola cuando vuelve la conexión.' },
    { titulo: 'Con prueba', texto: 'Un precinto roto o una avería se reporta con foto, hora y responsable.' },
  ];

  /** Cada paso indica la fila (equipo) en la que ocurre dentro del carril. */
  readonly lanes = ['Gerencia', 'Administración', 'Cliente'];
  readonly steps = [
    { lane: 0, title: 'Aparece la alerta', text: 'Alertas marca el viaje retrasado.' },
    { lane: 0, title: 'Revisa el contexto', text: 'Flota y Reportes muestran el buque y el periodo.' },
    { lane: 1, title: 'Actualiza el viaje', text: 'En Viajes se corrige el estado y la llegada.' },
    { lane: 2, title: 'El cliente lo ve', text: 'Mis envíos muestra «Con retraso» y la nueva fecha.' },
  ];
}
