import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { ConfirmacionService } from '../../../core/confirmacion.service';
import { registerNaviIcons } from '../../icons';
import { ConfirmSheetComponent } from './confirm-sheet.component';

/** Integración: la hoja real con `ConfirmacionService`; el overlay de Ionic no se presenta en jsdom. */
describe('ConfirmSheetComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  function montar() {
    registerNaviIcons();
    const fixture = TestBed.createComponent(ConfirmSheetComponent);
    fixture.detectChanges();
    const modal = fixture.nativeElement.querySelector('ion-modal') as HTMLElement & { isOpen: boolean };
    return { fixture, modal, confirmacion: TestBed.inject(ConfirmacionService) };
  }

  it('abre con la pregunta y solo la acción explícita confirma', async () => {
    const { fixture, modal, confirmacion } = montar();
    expect(modal.isOpen).toBe(false);
    const resultado = confirmacion.confirmar({ titulo: '¿Cerrar sesión?', accion: 'Cerrar sesión', seguro: 'Mantener sesión' });
    fixture.detectChanges();
    expect(modal.isOpen).toBe(true);
    expect(confirmacion.actual()).toMatchObject({ seguro: 'Mantener sesión', tono: 'peligro' });
    confirmacion.aceptar();
    fixture.detectChanges();
    expect(await resultado).toBe(true);
    expect(modal.isOpen).toBe(false);
  });

  it('la X, el fondo o el gesto (didDismiss) equivalen a la salida segura', async () => {
    const { fixture, modal, confirmacion } = montar();
    const resultado = confirmacion.confirmar({ titulo: '¿Descartar la solicitud?', accion: 'Descartar' });
    fixture.detectChanges();
    expect(confirmacion.actual()?.seguro).toBe('Volver');
    modal.dispatchEvent(new CustomEvent('didDismiss'));
    expect(await resultado).toBe(false);
  });

  it('una nueva pregunta resuelve la anterior como cancelada', async () => {
    const { confirmacion } = montar();
    const primera = confirmacion.confirmar({ titulo: 'A', accion: 'A' });
    const segunda = confirmacion.confirmar({ titulo: 'B', accion: 'B' });
    expect(await primera).toBe(false);
    confirmacion.cancelar();
    expect(await segunda).toBe(false);
  });
});
