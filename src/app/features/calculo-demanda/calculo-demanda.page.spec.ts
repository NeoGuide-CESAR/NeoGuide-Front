import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { CalculoDemandaPage } from './calculo-demanda.page';

describe('CalculoDemandaPage — sincronização de URL e etapa bloqueada', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
  });

  it('BUG-R2-05: ao abrir etapa bloqueada pela URL, redireciona para a primeira não concluída e sincroniza a URL com replaceUrl: true', () => {
    const http = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);
    const navegar = spyOn(router, 'navigate').and.resolveTo(true);

    const f = TestBed.createComponent(CalculoDemandaPage);
    f.componentRef.setInput('id', '1');
    f.componentRef.setInput('etapa', 5);
    f.detectChanges();

    http.expectOne('/api/v1/projects/1').flush({
      id: 1, nome: 'Edifício Aurora', status: 'RASCUNHO', tipoEdificacao: 'RESIDENCIAL_MULTIFAMILIAR',
      cep: '50050000', endereco: 'Rua Exemplo', bairro: 'Boa Vista', municipio: 'Recife', uf: 'PE',
      possuiVe: true, possuiIncendio: false, espacosComerciais: [],
      etapas: [
        { numero: 1, nome: 'Projeto', estado: 'CONCLUIDA' },
        { numero: 2, nome: 'Residencial', estado: 'ATUAL' },
        { numero: 3, nome: 'Área comum', estado: 'BLOQUEADA' },
        { numero: 4, nome: 'Comercial', estado: 'BLOQUEADA' },
        { numero: 5, nome: 'VE e bomba', estado: 'BLOQUEADA' },
      ],
    });
    http.expectOne('/api/v1/projects/1/etapas').flush({
      residencial: { tipologias: [] },
      areaComum: { cargas: [] },
      cargasEspeciais: null,
    });
    f.detectChanges();

    expect(f.componentInstance.etapaRedirecionada()).toBe(1);
    expect(navegar).toHaveBeenCalledWith(['/projetos', '1', 'etapa-2'], { replaceUrl: true });

    f.componentInstance.sincronizarUrlEtapa(2);
    expect(navegar).toHaveBeenCalledWith(['/projetos', '1', 'etapa-3'], { replaceUrl: true });
    http.match(() => true);
  });
});
