import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { ProjetosService } from '../../core/projetos/projetos.service';
import { HomePage } from './home.page';

describe('Home: projetos recentes e novidades', () => {
  it('cada projeto recente leva à mesma rota que o clique em Meus Projetos (/projetos/:id)', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const projetos = TestBed.inject(ProjetosService) as unknown as { _recentes: { set(v: unknown[]): void } };
    projetos._recentes.set([{ id: '12', nome: 'Residencial Jardim', status: 'rascunho', atualizadoEm: '2026-11-24T10:00:00' }]);
    const http = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(HomePage);
    f.detectChanges();
    http.expectOne('/api/v1/avisos').flush([]);
    f.detectChanges();

    const link = f.nativeElement.querySelector('a.projeto') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/projetos/12');
    expect(f.nativeElement.querySelector('#novidades')).toBeNull();
    expect(f.nativeElement.textContent).not.toContain('LOGO NEOENERGIA');
    expect(f.nativeElement.textContent).not.toContain('[imagem]');
    expect(f.nativeElement.querySelector('app-site-header .marca__logo svg')).not.toBeNull();
  });

  it('exibe a seção Novidades com os avisos reais retornados por GET /api/v1/avisos', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const http = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(HomePage);
    f.detectChanges();
    http.expectOne('/api/v1/avisos').flush([
      { id: 1, titulo: 'Atualização DIS-NOR-053', texto: 'Nova revisão disponível no portal.', publicadoEm: '2026-11-25' },
    ]);
    f.detectChanges();

    const secao = f.nativeElement.querySelector('[aria-labelledby="novidades"]') as HTMLElement;
    expect(secao).not.toBeNull();
    expect(secao.textContent).toContain('Atualização DIS-NOR-053');
    expect(secao.textContent).toContain('Nova revisão disponível no portal.');
  });
});
