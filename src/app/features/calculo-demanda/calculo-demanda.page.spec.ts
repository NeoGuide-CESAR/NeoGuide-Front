import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { EtapasApi } from '../../core/calculo/calculo.api';
import { complementosVazios, especiaisParaEnvio } from '../../core/projetos/dados-calculo';
import { dadosExemplo } from '../../core/projetos/dados-projeto';
import { CalculoDemandaPage } from './calculo-demanda.page';

const PROJETO = {
  id: 1, protocolo: 'PRJ-2026-0001', nome: 'Residencial Jardim', status: 'RASCUNHO', statusDescricao: 'Rascunho',
  tipoEdificacaoDescricao: 'Residencial multifamiliar', cep: '50050000', endereco: 'Rua do Exemplo, 120', bairro: 'Boa Viagem',
  municipio: 'Recife', uf: 'PE', possuiComercial: false, possuiVe: true, possuiIncendio: true,
  responsavel: 'Maria Souza', crea: 'ART 123', espacosComerciais: [],
};

const ETAPAS: EtapasApi = {
  residencial: { tipologias: [{ areaUtilM2: 65, quantidadeUnidades: 24, smartStudio: false }] },
  areaComum: { cargas: [] },
  cargasEspeciais: { qtdPontosVe: 4, potenciaVeKw: 7.4, potenciaBombaIncendioCv: 15, potenciaSolarInversorKw: null, medidorExclusivo: true },
};

describe('CalculoDemandaPage — edição via revisão', () => {
  it('preserva medidorExclusivo=true ao abrir e envia apenas PUT da etapa editada com origem=revisao', fakeAsync(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const http = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(CalculoDemandaPage);
    f.componentRef.setInput('id', '1');
    f.componentRef.setInput('etapa', '2');
    f.componentRef.setInput('origem', 'revisao');
    f.detectChanges();

    http.expectOne('/api/v1/projects/1').flush(PROJETO);
    http.expectOne('/api/v1/projects/1/etapas').flush(ETAPAS);
    http.match('/api/v1/catalogo/cargas-minimas-ocupacao').forEach(r => r.flush([]));
    f.detectChanges();

    expect(f.componentInstance.complementos().especiais.medidorExclusivo).toBeTrue();

    const atualizado = structuredClone(f.componentInstance.complementos());
    atualizado.residencial.grupos[0].unidades = 30;
    f.componentInstance.salvarAutomatico({ dados: f.componentInstance.dados(), complementos: atualizado });
    tick(400);

    const req = http.expectOne('/api/v1/projects/1/etapa-residencial');
    expect(req.request.method).toBe('PUT');
    req.flush({});
    http.expectOne('/api/v1/projects/1').flush(PROJETO);

    expect(f.componentInstance.complementos().especiais.medidorExclusivo).toBeTrue();
    http.verify();
    f.destroy();
  }));

  it('complementosVazios e especiaisParaEnvio preservam null em medidorExclusivo', () => {
    const c = complementosVazios();
    expect(c.especiais.medidorExclusivo).toBeNull();
    c.especiais = { pontos: 2, potenciaVeKw: 7.4, potenciaCv: 10, medidorExclusivo: null };
    expect(especiaisParaEnvio(dadosExemplo(), c)?.medidorExclusivo).toBeNull();
  });
});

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
