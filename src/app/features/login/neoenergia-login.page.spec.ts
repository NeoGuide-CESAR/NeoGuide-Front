import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { NeoenergiaLoginPage } from './neoenergia-login.page';
import { AnalistaPage } from '../analista/analista.page';
import { rotaInicialDoPerfil } from '../../core/auth/return-url';

describe('Acesso Neoenergia e Área do Analista (BUG-R2-13)', () => {
  let fixture: ComponentFixture<NeoenergiaLoginPage>;
  let http: HttpTestingController;
  let router: Router;

  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [NeoenergiaLoginPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(NeoenergiaLoginPage);
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
    fixture.destroy();
  });

  it('exibe aviso ao clicar no botão de entrada com conta corporativa', () => {
    const root = fixture.nativeElement as HTMLElement;
    const botaoSso = root.querySelector<HTMLButtonElement>('.corporativo')!;

    expect(botaoSso.disabled).toBeFalse();
    expect(botaoSso.textContent).toContain('Entrar com conta corporativa');
    expect(root.querySelector('.mensagem')).toBeNull();

    botaoSso.click();
    fixture.detectChanges();

    expect(root.querySelector('.mensagem')?.textContent).toContain('conta corporativa ainda não está disponível');
  });

  it('redireciona ROLE_ANALISTA para /analista após login com credenciais', () => {
    const navSpy = spyOn(router, 'navigateByUrl');
    const comp = fixture.componentInstance;
    comp.form.setValue({ documento: 'analista@neoenergia.com', senha: 'Senha123' });
    comp.entrar();

    const req = http.expectOne((r) => r.url.endsWith('/auth/login'));
    req.flush({
      token: 'jwt-analista',
      tipo: 'Bearer',
      role: 'ROLE_ANALISTA',
      usuario: { id: 10, name: 'Carlos Analista', email: 'analista@neoenergia.com', role: 'ROLE_ANALISTA' },
    });

    expect(navSpy).toHaveBeenCalledWith('/analista');
  });

  it('redireciona ROLE_PROJETISTA para /inicio após login com credenciais', () => {
    const navSpy = spyOn(router, 'navigateByUrl');
    const comp = fixture.componentInstance;
    comp.form.setValue({ documento: 'proj@exemplo.com', senha: 'Senha123' });
    comp.entrar();

    const req = http.expectOne((r) => r.url.endsWith('/auth/login'));
    req.flush({
      token: 'jwt-proj',
      tipo: 'Bearer',
      role: 'ROLE_PROJETISTA',
      usuario: { id: 11, name: 'Maria Projetista', email: 'proj@exemplo.com', role: 'ROLE_PROJETISTA' },
    });

    expect(navSpy).toHaveBeenCalledWith('/inicio');
  });

  it('resolve rotaInicialDoPerfil corretamente para analista e projetista', () => {
    expect(rotaInicialDoPerfil('analista')).toBe('/analista');
    expect(rotaInicialDoPerfil('projetista')).toBe('/inicio');
    expect(rotaInicialDoPerfil(undefined)).toBe('/inicio');
  });

  it('renderiza AnalistaPage com identificação do perfil e fila de projetos pendentes', async () => {
    sessionStorage.setItem(
      'neoguide.sessao',
      JSON.stringify({ id: '10', nome: 'Carlos Analista', email: 'analista@neoenergia.com', perfil: 'analista' }),
    );
    sessionStorage.setItem('neoguide.token', 'jwt-analista');

    const analistaFixture = TestBed.createComponent(AnalistaPage);
    analistaFixture.detectChanges();

    const req = http.expectOne((r) => r.url.endsWith('/analista/projects') && r.params.get('status') === 'EM_ANALISE');
    req.flush([]);
    analistaFixture.detectChanges();

    const root = analistaFixture.nativeElement as HTMLElement;

    expect(root.querySelector('h1')?.textContent).toContain('Área do Analista Neoenergia');
    expect(root.querySelector('.perfil-tag')?.textContent).toContain('Analista');
    const links = Array.from(root.querySelectorAll<HTMLAnchorElement>('.nav__link')).map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/analista', '/normas']);
    expect(root.querySelector('.aviso-mvp')).toBeNull();
    expect(root.querySelector('.estado-vazio')?.textContent).toContain('Fila de análise em dia');
    analistaFixture.destroy();
  });
});
