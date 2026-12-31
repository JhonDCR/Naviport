import { TestBed } from '@angular/core/testing';
import { Capacitor } from '@capacitor/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CAMERA_PLUGIN } from '../../../core/native/camera-native.service';
import { PermisoPromptService } from '../../../core/permisos/permiso-prompt.service';
import { NOTIFICACIONES_PORT } from '../../../core/permisos/permisos';
import { registerNaviIcons } from '../../icons';
import { PermisoSheetComponent } from './permiso-sheet.component';

/**
 * Integración: la hoja real conectada a `PermisoPromptService` y `PermisosService` (solo los plugins son dobles).
 * El overlay de Ionic no se presenta en jsdom, así que se comprueba el contrato con `<ion-modal>`: abre con la
 * solicitud, cierra al descartar, y el gesto/fondo/`X` (`didDismiss`) resuelve la solicitud sin conceder.
 */
describe('PermisoSheetComponent', () => {
  const camara = {
    checkPermissions: vi.fn(),
    requestPermissions: vi.fn(),
    getPhoto: vi.fn(),
  };

  beforeEach(() => {
    registerNaviIcons(); // como la app: los iconos no se piden por red
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    camara.checkPermissions.mockResolvedValue({ camera: 'prompt', photos: 'prompt' });
    camara.requestPermissions.mockResolvedValue({ camera: 'denied', photos: 'denied' });
    TestBed.configureTestingModule({
      imports: [PermisoSheetComponent],
      providers: [
        { provide: CAMERA_PLUGIN, useValue: camara },
        { provide: NOTIFICACIONES_PORT, useValue: { estado: vi.fn(), solicitar: vi.fn() } },
      ],
    });
  });

  afterEach(() => vi.restoreAllMocks());

  function montar() {
    const fixture = TestBed.createComponent(PermisoSheetComponent);
    fixture.detectChanges();
    const modal = fixture.nativeElement.querySelector('ion-modal') as HTMLElement & { isOpen: boolean };
    return { fixture, modal, prompt: TestBed.inject(PermisoPromptService) };
  }

  it('abre la hoja al pedir un permiso pendiente y la cierra con «Ahora no»', async () => {
    const { fixture, modal, prompt } = montar();
    expect(modal.isOpen).toBe(false);

    const resultado = prompt.asegurar('camara');
    await vi.waitFor(() => expect(prompt.solicitud()).not.toBeNull());
    fixture.detectChanges();
    expect(modal.isOpen).toBe(true);
    expect(camara.requestPermissions).not.toHaveBeenCalled(); // primero explica, no pregunta al sistema

    prompt.descartar();
    fixture.detectChanges();
    expect(await resultado).toBe(false);
    expect(modal.isOpen).toBe(false);
  });

  it('cerrar con el gesto, el fondo o la X (didDismiss) resuelve la solicitud sin conceder', async () => {
    const { fixture, modal, prompt } = montar();
    const resultado = prompt.asegurar('camara');
    await vi.waitFor(() => expect(prompt.solicitud()).not.toBeNull());
    fixture.detectChanges();

    modal.dispatchEvent(new CustomEvent('didDismiss'));
    fixture.detectChanges();
    expect(await resultado).toBe(false);
    expect(modal.isOpen).toBe(false);
  });

  it('si el sistema deniega, la hoja sigue abierta con los pasos para los ajustes', async () => {
    const { fixture, modal, prompt } = montar();
    void prompt.asegurar('camara');
    await vi.waitFor(() => expect(prompt.solicitud()).not.toBeNull());

    await prompt.permitir();
    fixture.detectChanges();
    expect(prompt.solicitud()).toEqual({ permiso: 'camara', estado: 'denegado' });
    expect(modal.isOpen).toBe(true);
    expect(fixture.componentInstance['ayuda']()).toContain('Ajustes');
    prompt.descartar();
  });
});
