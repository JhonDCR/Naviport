import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AYUDA, MANUAL } from '../../../core/contenido/ayuda';
import { WebAyudaComponent } from './web-ayuda.component';

describe('WebAyudaComponent', () => {
  beforeEach(() => {
    // jsdom no implementa <dialog>: se simula lo justo.
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) { this.setAttribute('open', ''); });
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    });
    TestBed.configureTestingModule({ imports: [WebAyudaComponent] });
  });

  function montar() {
    const fixture = TestBed.createComponent(WebAyudaComponent);
    fixture.componentRef.setInput('tema', 'reportes');
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    return { fixture, host, dialogo: host.querySelector('dialog') as HTMLDialogElement };
  }

  it('abre la ayuda de la pantalla y pasa al manual de gestión', () => {
    const { fixture, host, dialogo } = montar();
    (host.querySelector('.ayuda-boton') as HTMLButtonElement).click();
    expect(dialogo.open).toBe(true);
    expect(host.querySelector('h2')?.textContent).toBe(AYUDA.reportes.titulo);
    expect(host.querySelectorAll('ol.pasos li')).toHaveLength(AYUDA.reportes.pasos.length);

    const manual = [...host.querySelectorAll('footer button')].find(b => b.textContent?.includes('Manual')) as HTMLButtonElement;
    manual.click();
    fixture.detectChanges();
    expect(host.querySelector('h2')?.textContent).toBe(MANUAL.gestion.titulo);
  });

  it('al cerrar vuelve a la ayuda corta para la próxima vez', () => {
    const { fixture, host, dialogo } = montar();
    (host.querySelector('.ayuda-boton') as HTMLButtonElement).click();
    ([...host.querySelectorAll('footer button')].find(b => b.textContent?.includes('Manual')) as HTMLButtonElement).click();
    fixture.detectChanges();
    dialogo.close();
    fixture.detectChanges();
    expect(dialogo.open).toBe(false);
    expect(host.querySelector('h2')?.textContent).toBe(AYUDA.reportes.titulo);
  });
});
