import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { AuthService } from '../../core/auth/auth.service';
import { NeoStateService } from '../../core/neo/neo-state.service';
import { ProjetosService } from '../../core/projetos/projetos.service';
import { HomePage } from './home.page';

describe('Home: projetos recentes, novidades e navegação', () => {
  beforeEach(() => {
    sessionStorage.setItem('neoguide.token', 'token-teste');
    sessionStorage.setItem('neoguide.sessao', JSON.stringify({ id: '1', nome: 'Maria Souza', email: 'maria@neoguide.com', perfil: 'projetista' }));
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
  });

  afterEach(() => {
    sessionStorage.removeItem('neoguide.token');
    sessionStorage.removeItem('neoguide.sessao');
  });

  it('cada projeto recente leva à mesma rota que o clique em Meus Projetos (/projetos/:id)', () => {
    const projetos = TestBed.inject(ProjetosService) as unknown as { _recentes: { set(v: unknown[]): void } };
    projetos._recentes.set([{ id: '12', nome: 'Residencial Jardim', status: 'rascunho', atualizadoEm: '2026-11-24T10:00:00' }]);
    const http = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(HomePage);
    f.detectChanges();
    http.expectOne('/api/v1/avisos').flush([]);
    f.detectChanges();

    const link = f.nativeElement.querySelector('a.projeto') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/projetos/12');
    expect(f.nativeElement.querySelector('#novidades')).not.toBeNull();
    const placeholder = f.nativeElement.querySelector('.novidade--placeholder') as HTMLElement | null;
    expect(placeholder).not.toBeNull();
    expect(placeholder?.textContent).toContain('NORMA');
    expect(placeholder?.textContent).toContain('Atualização da DIS-NOR-053: critérios para cálculo de demanda acima de 50 kVA');
    expect(placeholder?.textContent).not.toContain('[imagem]');
    expect(placeholder?.textContent).not.toContain('[Título de um aviso sobre a norma ou o sistema]');
    const foto = placeholder?.querySelector('img.novidade__foto') as HTMLImageElement | null;
    expect(foto).not.toBeNull();
    expect(foto?.getAttribute('src')).toBe('/images/novidade-dis-nor-053.jpg');
    expect(foto?.getAttribute('alt')).toBe('Edificação residencial moderna em Recife');
    const acaoPlaceholder = placeholder?.querySelector('.novidade__link--placeholder') as HTMLElement | null;
    expect(acaoPlaceholder).not.toBeNull();
    expect(acaoPlaceholder?.tagName).toBe('SPAN');
    expect(acaoPlaceholder?.getAttribute('aria-disabled')).toBe('true');
    expect(acaoPlaceholder?.textContent).toContain('Continue lendo');
    expect(placeholder?.querySelector('a')).toBeNull();
    expect(f.nativeElement.textContent).not.toContain('LOGO NEOENERGIA');
    const logo = f.nativeElement.querySelector('app-site-header .marca__logo img') as HTMLImageElement | null;
    expect(logo).not.toBeNull();
    expect(logo?.getAttribute('src')).toBe('/images/logo-neoenergia.png');
    expect(logo?.getAttribute('alt')).toBe('Neoenergia');
  });

  it('exibe a seção Novidades com os avisos reais retornados por GET /api/v1/avisos', () => {
    const http = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(HomePage);
    f.detectChanges();
    http.expectOne('/api/v1/avisos').flush([
      { id: 1, titulo: 'Atualização DIS-NOR-053', texto: 'Nova revisão disponível no portal.', publicadoEm: '2026-11-25' },
    ]);
    f.detectChanges();

    const secao = f.nativeElement.querySelector('[aria-labelledby="novidades"]') as HTMLElement;
    expect(secao).not.toBeNull();
    expect(secao.querySelector('.novidade--placeholder')).toBeNull();
    expect(secao.textContent).toContain('Atualização DIS-NOR-053');
    expect(secao.textContent).toContain('Nova revisão disponível no portal.');
  });

  it('BUG-R2-10: card Tirar dúvidas com o Neo abre o painel via NeoStateService e Continuar cálculo fica desabilitado sem rascunho', () => {
    const neo = TestBed.inject(NeoStateService);
    const abrirPainel = spyOn(neo, 'abrirPainel');
    const f = TestBed.createComponent(HomePage);
    f.detectChanges();

    const botoesAtalho = Array.from(f.nativeElement.querySelectorAll('button.atalho') as NodeListOf<HTMLButtonElement>);
    const continuar = botoesAtalho.find(b => b.textContent?.includes('Continuar cálculo'));
    const tirarDuvidas = botoesAtalho.find(b => b.textContent?.includes('Tirar dúvidas com o Neo'));

    expect(continuar?.disabled).toBeTrue();
    expect(tirarDuvidas?.disabled).toBeFalse();

    tirarDuvidas!.click();
    expect(abrirPainel).toHaveBeenCalledTimes(1);
  });

  it('BUG-R2-10: header centraliza dropdown do usuário (Perfil e Sair) e não há links href="#" mortos', () => {
    const router = TestBed.inject(Router);
    const auth = TestBed.inject(AuthService);
    const navegar = spyOn(router, 'navigateByUrl').and.resolveTo(true);
    const sair = spyOn(auth, 'sair').and.callThrough();

    const f = TestBed.createComponent(HomePage);
    f.detectChanges();

    expect(f.nativeElement.querySelectorAll('a[href="#"]').length).toBe(0);

    const btnUsuario = f.nativeElement.querySelector('.usuario__btn') as HTMLButtonElement;
    expect(btnUsuario).not.toBeNull();
    expect(btnUsuario.textContent).toContain('Maria Souza');

    btnUsuario.click();
    f.detectChanges();

    const linkPerfil = f.nativeElement.querySelector('#menu-usuario a[href="/perfil"]') as HTMLAnchorElement;
    expect(linkPerfil).not.toBeNull();

    const btnSair = f.nativeElement.querySelector('#menu-usuario button') as HTMLButtonElement;
    btnSair.click();
    expect(sair).toHaveBeenCalledTimes(1);
    expect(navegar).toHaveBeenCalledWith('/login');
  });
});
