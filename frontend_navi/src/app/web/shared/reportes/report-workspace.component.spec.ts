import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../environments/environment';
import { WebSessionService } from '../../acceso/web-session.service';
import { ReportExportService } from './report-export.service';
import { ReportWorkspaceComponent } from './report-workspace.component';

const reportData = {
  periodo: 'mes' as const,
  ingresosUSD: 1800,
  costoOperativoUSD: 800,
  margenOperativoUSD: 1000,
  margenPorcentaje: 55.5,
  viajesCompletados: 5,
  puntualidad: 80,
  evolucionIngresos: [],
  cargaPorRuta: [{ ruta: 'Guayaquil → Callao', toneladas: 12, viajes: 2 }],
};

function jsonResponse(data: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => data,
  } as Response;
}

describe('ReportWorkspaceComponent', () => {
  let fixture: ComponentFixture<ReportWorkspaceComponent>;
  let fetchMock: ReturnType<typeof vi.fn>;
  let query: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let reportExport: {
    createPdf: ReturnType<typeof vi.fn>;
    createExcel: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    const file = { blob: new Blob(['archivo']), filename: 'naviport.pdf' };
    reportExport = {
      createPdf: vi.fn().mockResolvedValue(file),
      createExcel: vi.fn().mockResolvedValue(file),
    };
    query = new BehaviorSubject(convertToParamMap({}));
    const session = signal({
      accessToken: 'manager-token',
      usuario: { nombre: 'Gerente', correo: 'gerente@example.test', rol: 'gerente' },
    });

    fetchMock = vi.fn((input: RequestInfo | URL) => {
      const requestUrl = new URL(input.toString());
      const period = requestUrl.pathname.includes('/rango') ? 'rango' : requestUrl.searchParams.get('periodo') ?? 'mes';
      if (requestUrl.pathname.endsWith('/exportar-csv')) {
        return Promise.resolve(jsonResponse({
          data: {
            filename: `naviport-reporte-${period}.csv`,
            mimeType: 'text/csv;charset=utf-8',
            totalRegistros: 1,
            csvContent: 'Codigo\nV-001',
          },
        }));
      }
      const data = {
        ...reportData, periodo: period,
        ...(period === 'rango' ? { desde: requestUrl.searchParams.get('desde'), hasta: requestUrl.searchParams.get('hasta') } : {}),
      };
      return Promise.resolve(jsonResponse({ data }));
    });
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    vi.stubGlobal('ResizeObserver', class {
      constructor(_callback: ResizeObserverCallback) {}
      observe(): void {}
      disconnect(): void {}
    });

    await TestBed.configureTestingModule({
      imports: [ReportWorkspaceComponent],
      providers: [
        { provide: WebSessionService, useValue: { session, expire: vi.fn(() => true) } },
        { provide: ReportExportService, useValue: reportExport },
        { provide: ActivatedRoute, useValue: { queryParamMap: query, snapshot: { queryParamMap: query.value } } },
        { provide: Router, useValue: {
          url: '/gerente/reportes',
          navigate: vi.fn((commands: unknown[], options) => {
            if (commands.length === 0 && options?.queryParams) {
              query.next(convertToParamMap(options.queryParams));
            }
            return Promise.resolve(true);
          }),
        } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ReportWorkspaceComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('loads period data from the reports API using the manager token', async () => {
    await vi.waitFor(() => expect(fixture.componentInstance.report()?.periodo).toBe('mes'));
    fixture.detectChanges();

    expect(fetchMock).toHaveBeenCalledWith(
      `${environment.webApiBaseUrl}/kpis/reportes?periodo=mes`,
      expect.objectContaining({ headers: { Authorization: 'Bearer manager-token' } }),
    );
    expect(fixture.nativeElement.textContent).toContain('Margen operativo');
    expect(fixture.nativeElement.textContent).toContain('Guayaquil → Callao');
  });

  it('reloads report data when the selected period changes', async () => {
    fixture.componentInstance.setPeriod('trimestre');
    fixture.detectChanges();

    await vi.waitFor(() => expect(fixture.componentInstance.report()?.periodo).toBe('trimestre'));
    expect(fetchMock).toHaveBeenCalledWith(
      `${environment.webApiBaseUrl}/kpis/reportes?periodo=trimestre`,
      expect.objectContaining({ headers: { Authorization: 'Bearer manager-token' } }),
    );
  });

  it('downloads the selected period CSV from the reports API', async () => {
    const createObjectUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:report');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    fixture.componentInstance.setPeriod('trimestre');
    fixture.detectChanges();
    await vi.waitFor(() => expect(fixture.componentInstance.report()?.periodo).toBe('trimestre'));
    await fixture.componentInstance.downloadCsv();

    expect(fetchMock).toHaveBeenCalledWith(
      `${environment.webApiBaseUrl}/kpis/reportes/exportar-csv?periodo=trimestre`,
      expect.objectContaining({ headers: { Authorization: 'Bearer manager-token' } }),
    );
    expect(createObjectUrl).toHaveBeenCalledOnce();
    expect(click).toHaveBeenCalledOnce();
  });

  it('exports the loaded report to PDF and Excel', async () => {
    await vi.waitFor(() => expect(fixture.componentInstance.report()?.periodo).toBe('mes'));

    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:report');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    await fixture.componentInstance.downloadPdf();
    await fixture.componentInstance.downloadExcel();

    expect(reportExport.createPdf).toHaveBeenCalledWith(reportData, 'Último mes', 2, undefined, ['resumen', 'evolucion', 'rutas']);
    expect(reportExport.createExcel).toHaveBeenCalledWith(reportData, 'Último mes', 2, undefined);
    expect(click).toHaveBeenCalledTimes(2);
  });

  it('reads the report period from a shared link and preserves the admin query', async () => {
    query.next(convertToParamMap({ vista: 'reportes', periodo: 'anio' }));
    fixture.detectChanges();
    await vi.waitFor(() => expect(fixture.componentInstance.report()?.periodo).toBe('anio'));

    fixture.componentInstance.setPeriod('trimestre');
    const router = TestBed.inject(Router);
    expect(router.navigate).toHaveBeenCalledWith([], expect.objectContaining({
      queryParams: { periodo: 'trimestre' }, queryParamsHandling: 'merge',
    }));
  });

  it('applies a complete range and forwards only the chosen sections to PDF', async () => {
    const workspace = fixture.componentInstance;
    workspace.setPeriod('rango');
    fixture.detectChanges();
    expect(workspace.rangePending()).toBe(true);
    workspace.draftRange.set({ from: '2026-11-01', to: '2026-11-30' });
    workspace.applyRange();
    fixture.detectChanges();
    await vi.waitFor(() => expect(workspace.report()?.periodo).toBe('rango'));
    expect(fetchMock.mock.calls.at(-1)?.[0]).toBe(`${environment.webApiBaseUrl}/kpis/reportes/rango?desde=2026-11-01&hasta=2026-11-30`);
    workspace.toggleSection('evolucion', false);
    workspace.toggleSection('rutas', false);
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:report');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    await workspace.downloadPdf();
    expect(reportExport.createPdf).toHaveBeenCalledWith(
      expect.objectContaining({ periodo: 'rango' }), '01/11/2026 – 30/11/2026', 2, undefined, ['resumen'],
    );
  });

  it('prevents duplicate exports and discards the file after leaving the view', async () => {
    await vi.waitFor(() => expect(fixture.componentInstance.report()).not.toBeNull());
    let finish!: (value: { blob: Blob; filename: string }) => void;
    reportExport.createPdf.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const createObjectUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:report');
    const first = fixture.componentInstance.downloadPdf();
    await fixture.componentInstance.downloadPdf();
    expect(reportExport.createPdf).toHaveBeenCalledOnce();

    fixture.destroy();
    finish({ blob: new Blob(['archivo']), filename: 'naviport.pdf' });
    await first;
    expect(createObjectUrl).not.toHaveBeenCalled();
    expect(click).not.toHaveBeenCalled();
  });

  it('does not show the API fallback punctuality when there are no trips', async () => {
    await vi.waitFor(() => expect(fixture.componentInstance.report()?.periodo).toBe('mes'));
    fixture.componentInstance.report.set({
      ...reportData,
      viajesCompletados: 0,
      puntualidad: 100,
      cargaPorRuta: [],
    });
    fixture.detectChanges();

    expect(fixture.componentInstance.punctualitySummary()).toBe('Sin viajes para calcular puntualidad');
    expect(fixture.nativeElement.textContent).not.toContain('100 %');
  });

  it('expires session and redirects to /servicios preserving destino on 401', async () => {
    await vi.waitFor(() => expect(fixture.componentInstance.report()?.periodo).toBe('mes'));
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: async () => ({}),
    } as Response);

    fixture.componentInstance.setPeriod('trimestre');
    const router = TestBed.inject(Router);
    await vi.waitFor(() => expect(router.navigate).toHaveBeenCalledWith(['/servicios'], {
      queryParams: { acceso: 'login', destino: '/gerente/reportes' },
      replaceUrl: true,
    }));
  });
});
