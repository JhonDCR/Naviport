import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { AYUDA } from '../../../core/contenido/ayuda';
import { registerNaviIcons } from '../../icons';
import { AyudaComponent } from './ayuda.component';

/** El overlay de Ionic no se presenta en jsdom: se comprueba el contrato con `<ion-modal>` (isOpen y didDismiss). */
describe('AyudaComponent', () => {
  beforeEach(() => {
    registerNaviIcons();
    TestBed.configureTestingModule({ imports: [AyudaComponent] });
  });

  function montar() {
    const fixture = TestBed.createComponent(AyudaComponent);
    fixture.componentRef.setInput('tema', 'escaner');
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const boton = host.querySelector('button.ayuda-boton') as HTMLButtonElement;
    const modal = host.querySelector('ion-modal') as HTMLElement & { isOpen: boolean };
    return { fixture, boton, modal };
  }

  it('el botón «?» nombra la pantalla para lectores de pantalla', () => {
    const { boton } = montar();
    expect(boton.textContent?.trim()).toBe('?');
    expect(boton.getAttribute('aria-label')).toBe(`Ayuda: ${AYUDA.escaner.titulo}`);
  });

  it('abre la hoja al tocarlo y se cierra con el gesto o la X (didDismiss)', () => {
    const { fixture, boton, modal } = montar();
    expect(modal.isOpen).toBe(false);
    boton.click();
    fixture.detectChanges();
    expect(modal.isOpen).toBe(true);

    modal.dispatchEvent(new CustomEvent('didDismiss'));
    fixture.detectChanges();
    expect(modal.isOpen).toBe(false);
  });
});
