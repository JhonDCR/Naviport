import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ConfirmDialogComponent } from './confirm-dialog.component';

/** jsdom no implementa el diálogo modal: se simula lo justo (abrir, cerrar y el evento `close`). */
function simularDialogo(dialog: HTMLDialogElement): void {
  dialog.showModal = () => dialog.setAttribute('open', '');
  dialog.close = () => {
    dialog.removeAttribute('open');
    dialog.dispatchEvent(new Event('close'));
  };
}

function montar() {
  const fixture = TestBed.createComponent(ConfirmDialogComponent);
  fixture.detectChanges();
  const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
  simularDialogo(dialog);
  const preguntar = (stay?: string) => {
    const respuesta = fixture.componentInstance.ask({
      title: '¿Salir sin guardar?', message: 'Los últimos cambios no se pudieron guardar.',
      accept: 'Salir sin guardar', tone: 'danger', ...(stay ? { stay } : {}),
    });
    fixture.detectChanges();
    return respuesta;
  };
  const botones = () => [...dialog.querySelectorAll<HTMLButtonElement>('footer button')];
  return { fixture, dialog, preguntar, botones };
}

describe('ConfirmDialogComponent', () => {
  it('muestra la pregunta, el contexto, la X y la salida segura con su texto', () => {
    const { dialog, preguntar, botones } = montar();
    void preguntar('Seguir editando');
    expect(dialog.querySelector('h2')?.textContent).toBe('¿Salir sin guardar?');
    expect(dialog.querySelector('.dialog-x')).not.toBeNull();
    expect(botones().map((b) => b.textContent?.trim())).toEqual(['Seguir editando', 'Salir sin guardar']);
    expect(botones()[1].classList).toContain('g-button-danger');
  });

  it('sin texto propio, la salida segura dice «Volver»', () => {
    const { preguntar, botones } = montar();
    void preguntar();
    expect(botones()[0].textContent?.trim()).toBe('Volver');
  });

  it('solo la acción explícita resuelve true; la salida segura y la X, false', async () => {
    const { dialog, preguntar, botones } = montar();
    const acepta = preguntar();
    botones()[1].click();
    expect(await acepta).toBe(true);
    expect(dialog.open).toBe(false);

    const segura = preguntar();
    botones()[0].click();
    expect(await segura).toBe(false);

    const conX = preguntar();
    dialog.querySelector<HTMLButtonElement>('.dialog-x')!.click();
    expect(await conX).toBe(false);
  });
});
