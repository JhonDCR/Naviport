import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSessionService } from '../../acceso/web-session.service';
import { ProfilePage } from './profile.page';

describe('ProfilePage', () => {
  let fixture: ComponentFixture<ProfilePage>;
  let navigate: ReturnType<typeof vi.fn>;
  let expire: ReturnType<typeof vi.fn>;
  let updateAccount: ReturnType<typeof vi.fn>;
  let sessionSignal: ReturnType<typeof signal<{ accessToken: string; usuario: { nombre: string; correo: string; rol: string } } | null>>;

  beforeEach(async () => {
    sessionSignal = signal<{ accessToken: string; usuario: { nombre: string; correo: string; rol: string } } | null>({
      accessToken: 'profile-token',
      usuario: { nombre: 'Ana', correo: 'ana@naviport.ec', rol: 'gerente' },
    });
    expire = vi.fn(() => true);
    updateAccount = vi.fn();
    navigate = vi.fn().mockResolvedValue(true);

    await TestBed.configureTestingModule({
      imports: [ProfilePage],
      providers: [
        { provide: WebSessionService, useValue: { session: sessionSignal.asReadonly(), expire, updateAccount } },
        { provide: Router, useValue: { url: '/gerente/perfil', navigate } },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('expires session and redirects to /servicios when loading profile returns 401', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ message: 'No autorizado' }),
    } as Response));

    fixture = TestBed.createComponent(ProfilePage);
    fixture.detectChanges();

    await vi.waitFor(() => expect(expire).toHaveBeenCalledWith('profile-token'));
    expect(navigate).toHaveBeenCalledWith(['/servicios'], {
      queryParams: { acceso: 'login', destino: '/gerente/perfil' },
      replaceUrl: true,
    });
  });

  it('aborts in-flight profile load when component is destroyed', () => {
    let capturedSignal: AbortSignal | undefined;
    vi.stubGlobal('fetch', vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      capturedSignal = init?.signal ?? undefined;
      return new Promise<Response>(() => undefined);
    }));

    fixture = TestBed.createComponent(ProfilePage);
    fixture.detectChanges();

    expect(capturedSignal).toBeDefined();
    expect(capturedSignal?.aborted).toBe(false);

    fixture.destroy();
    expect(capturedSignal?.aborted).toBe(true);
  });
});
