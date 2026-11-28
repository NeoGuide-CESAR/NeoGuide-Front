import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { ProjetosService } from '../../core/projetos/projetos.service';
import { MeusProjetosPage } from './meus-projetos.page';

describe('MeusProjetosPage', () => {
  beforeEach(() => {
    sessionStorage.setItem('neoguide.token', 'token-teste');
    sessionStorage.setItem('neoguide.sessao', JSON.stringify({ id: '1', nome: 'Maria Souza', email: 'maria@neoguide.com', perfil: 'projetista' }));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ProjetosService,
          useValue: {
            listar: () => of({
              itens: [{ id: '1', nome: 'Edifício Aurora', status: 'rascunho', atualizadoEm: '2026-11-24T10:00:00' }],
              pagina: 1,
              totalPaginas: 1,
              total: 1,
              totalGeral: 1,
              totais: { todos: 1, rascunho: 1, em_analise: 0, aprovado: 0, reprovado: 0 },
            }),
          },
        },
      ],
    });
  });

  afterEach(() => {
    sessionStorage.removeItem('neoguide.token');
    sessionStorage.removeItem('neoguide.sessao');
  });

  it('BUG-R2-08: voltar() sempre navega para /inicio e atualizarUrl usa replaceUrl: true', () => {
    const router = TestBed.inject(Router);
    const navegar = spyOn(router, 'navigate').and.resolveTo(true);

    const f = TestBed.createComponent(MeusProjetosPage);
    f.detectChanges();

    f.componentInstance.selecionarStatus('rascunho');
    expect(navegar).toHaveBeenCalledWith(
      [],
      jasmine.objectContaining({ queryParamsHandling: 'merge', replaceUrl: true }),
    );

    f.componentInstance.voltar();
    expect(navegar).toHaveBeenCalledWith(['/inicio']);
  });

  it('BUG-R2-10: exibe dropdown funcional do usuário autenticado no cabeçalho de /meus-projetos', () => {
    const f = TestBed.createComponent(MeusProjetosPage);
    f.detectChanges();

    const btnUsuario = f.nativeElement.querySelector('.usuario__btn') as HTMLButtonElement;
    expect(btnUsuario).not.toBeNull();
    expect(btnUsuario.textContent).toContain('Maria Souza');
    expect(f.nativeElement.querySelectorAll('a[href="#"]').length).toBe(0);
  });
});
