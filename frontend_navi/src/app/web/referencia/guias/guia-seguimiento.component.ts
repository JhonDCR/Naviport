import { Component, computed, signal } from '@angular/core';
import { limpiarCodigo, revisarCodigo } from '../codigo-contenedor';

/**
 * Cuerpo de la guía de seguimiento: una ficha de ejemplo con sus partes numeradas, el significado de cada
 * estado del viaje y cómo se lee el código de un contenedor (norma ISO 6346).
 */
@Component({
  selector: 'app-guia-seguimiento',
  templateUrl: './guia-seguimiento.component.html',
  styleUrl: './guia-seguimiento.component.scss',
})
export class GuiaSeguimientoComponent {
  /** Código que escribe el visitante; se revisa en el navegador, no se envía a ningún sitio. */
  readonly escrito = signal('');
  readonly revision = computed(() => revisarCodigo(this.escrito()));

  escribir(campo: HTMLInputElement): void {
    const limpio = limpiarCodigo(campo.value);
    campo.value = limpio;
    this.escrito.set(limpio);
  }

  readonly parts = [
    { title: 'Estado del viaje', text: 'Resume la situación del envío. Cambia cuando se registra un movimiento como el zarpe o la llegada.' },
    { title: 'Llegada estimada', text: 'Fecha prevista de arribo a Guayaquil. Si el buque se demora, se actualiza aquí.' },
    { title: 'Último evento', text: 'El movimiento más reciente, con lugar y hora. Te dice qué pasó, no solo en qué estado está.' },
    { title: 'Historial', text: 'Todos los movimientos en orden. Los que aún no ocurren aparecen como Pendiente.' },
  ];

  readonly events = [
    { title: 'Arribo a Guayaquil', place: 'Puerto de Guayaquil', when: 'Previsto', done: false },
    { title: 'Zarpe registrado', place: 'Terminal Yangshan, Shanghái', when: '14 nov · 18:40', done: true },
    { title: 'Contenedor cargado a bordo', place: 'Terminal Yangshan, Shanghái', when: '14 nov · 09:15', done: true },
  ];

  readonly states = [
    { tone: 'scheduled', label: 'Programado', meaning: 'El viaje tiene buque y fecha de salida, pero aún no zarpa.', action: 'Confirma origen y código del contenedor.' },
    { tone: 'route', label: 'En ruta', meaning: 'El buque zarpó y la carga está en tránsito.', action: 'Revisa el último evento y la llegada estimada.' },
    { tone: 'late', label: 'Con retraso', meaning: 'La llegada prevista se superó o se movió.', action: 'Mira la nueva fecha y los avisos del envío.' },
    { tone: 'port', label: 'En puerto', meaning: 'El buque atracó en Guayaquil y se descarga.', action: 'Coordina el retiro de la carga.' },
    { tone: 'done', label: 'Completado', meaning: 'El envío se cerró.', action: 'Queda en el historial de Mis envíos.' },
  ];

  readonly code = [
    { value: 'NVP', label: 'Propietario', text: 'Tres letras de la empresa dueña del equipo.' },
    { value: 'U', label: 'Categoría', text: 'U indica contenedor de carga.' },
    { value: '482193', label: 'Número de serie', text: 'Seis dígitos que identifican la unidad.' },
    { value: '0', label: 'Dígito de control', text: 'Se calcula con los anteriores para detectar errores de tipeo.' },
  ];
}
