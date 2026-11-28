import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, shareReplay, throwError, catchError } from 'rxjs';

import { API_BASE } from '../api/api.config';

/** Uma ocupação da DIS-NOR-030 Tabela 22 (CargaMinimaOcupacaoResponse do back). */
export interface OcupacaoComercial {
  codigo: string;
  rotulo: string;
  cargaMinimaWm2: number;
  fatorDemandaIlum: number;
  fatorPotencia: number;
  escalonado: boolean;
  regraNormativa: string | null;
}

/** Uma faixa de área da DIS-NOR-053 Quadro 35 (GET /api/v1/catalogo/faixas-area). */
export interface FaixaArea {
  minAreaM2: number;
  maxAreaM2: number;
  rotulo: string;
  demandaUnitariakVa: number;
}

/** Catálogos de referência do back. Ficam em memória da sessão (não usam armazenamento do navegador). */
@Injectable({ providedIn: 'root' })
export class CatalogoService {
  private readonly http = inject(HttpClient);
  private ocupacoes?: Observable<OcupacaoComercial[]>;
  private faixas?: Observable<FaixaArea[]>;

  /** Lista de finalidades da etapa comercial. Em caso de falha, o próximo acesso tenta de novo. */
  ocupacoesComerciais(): Observable<OcupacaoComercial[]> {
    this.ocupacoes ??= this.http.get<OcupacaoComercial[]>(`${API_BASE}/catalogo/cargas-minimas-ocupacao`).pipe(
      shareReplay(1),
      catchError((erro: unknown) => {
        this.ocupacoes = undefined;
        return throwError(() => erro);
      }),
    );
    return this.ocupacoes;
  }

  /** Quadro 35 da DIS-NOR-053 (demanda unitária por área útil do apartamento). Em caso de falha, o próximo acesso tenta de novo. */
  faixasArea(): Observable<FaixaArea[]> {
    this.faixas ??= this.http.get<FaixaArea[]>(`${API_BASE}/catalogo/faixas-area`).pipe(
      shareReplay(1),
      catchError((erro: unknown) => {
        this.faixas = undefined;
        return throwError(() => erro);
      }),
    );
    return this.faixas;
  }
}
