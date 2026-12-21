import { TestBed } from '@angular/core/testing';
import { Capacitor } from '@capacitor/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CAMERA_PLUGIN } from '../native/camera-native.service';
import { PermisoPromptService } from './permiso-prompt.service';
import { ayudaParaPermiso, estadoDesdePlugin, type EstadoPermiso, NOTIFICACIONES_PORT, PermisosService } from './permisos';

function configurar(opciones: { camara?: string; pedirCamara?: string; notif?: EstadoPermiso; pedirNotif?: EstadoPermiso } = {}) {
  const camara = {
    checkPermissions: vi.fn().mockResolvedValue({ camera: opciones.camara ?? 'prompt', photos: 'prompt' }),
    requestPermissions: vi.fn().mockResolvedValue({ camera: opciones.pedirCamara ?? 'granted', photos: 'granted' }),
    getPhoto: vi.fn(),
  };
  const notif = {
    estado: vi.fn().mockResolvedValue(opciones.notif ?? 'por-preguntar'),
    solicitar: vi.fn().mockResolvedValue(opciones.pedirNotif ?? 'concedido'),
  };
  TestBed.configureTestingModule({
    providers: [{ provide: CAMERA_PLUGIN, useValue: camara }, { provide: NOTIFICACIONES_PORT, useValue: notif }],
  });
  return { camara, notif, prompt: TestBed.inject(PermisoPromptService), permisos: TestBed.inject(PermisosService) };
}

describe('permisos', () => {
  beforeEach(() => vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true));
  afterEach(() => vi.restoreAllMocks());

  it('traduce el vocabulario de los plugins', () => {
    expect(estadoDesdePlugin('granted')).toBe('concedido');
    expect(estadoDesdePlugin('denied')).toBe('denegado');
    expect(estadoDesdePlugin('prompt')).toBe('por-preguntar');
    expect(estadoDesdePlugin('prompt-with-rationale')).toBe('por-preguntar');
  });

  it('consultar el estado no muestra el diálogo del sistema', async () => {
    const { camara, notif, permisos } = configurar({ camara: 'denied' });
    expect(await permisos.estado('camara')).toBe('denegado');
    expect(await permisos.estado('notificaciones')).toBe('por-preguntar');
    expect(camara.requestPermissions).not.toHaveBeenCalled();
    expect(notif.solicitar).not.toHaveBeenCalled();
  });

  it('con el permiso ya concedido no muestra nada y devuelve true', async () => {
    const { prompt } = configurar({ camara: 'granted' });
    expect(await prompt.asegurar('camara')).toBe(true);
    expect(prompt.solicitud()).toBeNull();
  });

  it('explica primero y solo pide al sistema tras «Permitir»', async () => {
    const { camara, prompt } = configurar();
    const resultado = prompt.asegurar('camara');
    await vi.waitFor(() => expect(prompt.solicitud()).toEqual({ permiso: 'camara', estado: 'por-preguntar' }));
    expect(camara.requestPermissions).not.toHaveBeenCalled();
    await prompt.permitir();
    expect(await resultado).toBe(true);
    expect(prompt.solicitud()).toBeNull();
  });

  it('si el sistema deniega, pasa a las instrucciones de ajustes y permite reintentar', async () => {
    const { camara, prompt } = configurar({ pedirCamara: 'denied' });
    const resultado = prompt.asegurar('camara');
    await vi.waitFor(() => expect(prompt.solicitud()).not.toBeNull());
    await prompt.permitir();
    expect(prompt.solicitud()).toEqual({ permiso: 'camara', estado: 'denegado' });
    // El usuario lo activa en los ajustes y vuelve.
    camara.checkPermissions.mockResolvedValue({ camera: 'granted', photos: 'granted' });
    await prompt.reintentar();
    expect(await resultado).toBe(true);
  });

  it('«Ahora no» devuelve false sin pedir nada y no deja promesas colgadas', async () => {
    const { notif, prompt } = configurar();
    const primera = prompt.asegurar('notificaciones');
    await vi.waitFor(() => expect(prompt.solicitud()).not.toBeNull());
    const segunda = prompt.asegurar('camara'); // reemplaza a la primera
    expect(await primera).toBe(false);
    await vi.waitFor(() => expect(prompt.solicitud()?.permiso).toBe('camara'));
    prompt.descartar();
    expect(await segunda).toBe(false);
    expect(notif.solicitar).not.toHaveBeenCalled();
  });

  it('sin hardware o API devuelve false sin mostrar la hoja', async () => {
    const { prompt } = configurar({ notif: 'no-disponible' });
    expect(await prompt.asegurar('notificaciones')).toBe(false);
    expect(prompt.solicitud()).toBeNull();
  });

  it('indica dónde activar cada permiso según la plataforma', () => {
    expect(ayudaParaPermiso('camara', true)).toContain('Ajustes');
    expect(ayudaParaPermiso('camara', false)).toContain('Permisos del sitio');
    expect(ayudaParaPermiso('notificaciones', true)).toContain('Notificaciones');
  });
});

describe('motivoDeBloqueo', () => {
  it('bloquea con un motivo de una línea solo si está denegado o sin soporte', async () => {
    const { motivoDeBloqueo } = await import('./permisos');
    expect(motivoDeBloqueo('notificaciones', 'denegado', true)).toContain('Ajustes');
    expect(motivoDeBloqueo('notificaciones', 'denegado', false)).toContain('navegador');
    expect(motivoDeBloqueo('camara', 'no-disponible', true)).toContain('cámara');
    expect(motivoDeBloqueo('camara', 'por-preguntar', true)).toBeNull();
    expect(motivoDeBloqueo('camara', 'concedido', true)).toBeNull();
  });
});
