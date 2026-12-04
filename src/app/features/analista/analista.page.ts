import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { AnalistaProjetoResumo, AnalistaService, rotuloDiasNaFila } from '../../core/analista/analista.service';
import { AuthService } from '../../core/auth/auth.service';
import { kva, soData } from '../../core/calculo/formatos';
import { SkeletonComponent } from '../../shared/calculo/skeleton.component';
import { SiteFooterComponent } from '../../shared/layout/site-footer.component';
import { LinkNav, SiteHeaderComponent } from '../../shared/layout/site-header.component';

/** Fila de projetos pendentes para análise técnica (ROLE_ANALISTA). */
@Component({
  selector: 'app-analista-page',
  standalone: true,
  imports: [RouterLink, SiteHeaderComponent, SiteFooterComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './analista.page.html',
  styleUrl: './analista.page.scss',
})
export class AnalistaPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly analistaService = inject(AnalistaService);
  private readonly router = inject(Router);

  readonly usuario = this.auth.usuario;
  readonly links: LinkNav[] = [
    { rotulo: 'Fila de análise', rota: '/analista' },
    { rotulo: 'Normas', rota: '/normas' },
  ];

  readonly carregando = signal(true);
  readonly erro = signal(false);
  readonly projetos = signal<AnalistaProjetoResumo[]>([]);
  readonly totalPendentes = computed(() => this.projetos().length);
  readonly resumoContagem = computed(() => {
    const n = this.totalPendentes();
    if (n === 0) return 'Nenhum projeto pendente';
    return n === 1 ? '1 projeto pendente na fila' : `${n} projetos pendentes na fila`;
  });

  readonly kva = kva;
  readonly soData = soData;
  readonly rotuloDias = rotuloDiasNaFila;

  ngOnInit(): void {
    this.carregar();
  }

  carregar(): void {
    this.carregando.set(true);
    this.erro.set(false);
    this.analistaService.listar('EM_ANALISE').subscribe({
      next: (lista) => {
        this.projetos.set(lista ?? []);
        this.carregando.set(false);
      },
      error: () => {
        this.erro.set(true);
        this.carregando.set(false);
      },
    });
  }

  localidade(p: AnalistaProjetoResumo): string {
    if (!p.uf) return p.municipio || '—';
    const suf = p.uf.toUpperCase();
    if (p.municipio && p.municipio.toUpperCase().endsWith(suf)) return p.municipio;
    return p.municipio ? `${p.municipio} / ${suf}` : suf;
  }

  sair(): void {
    this.auth.sair();
    void this.router.navigateByUrl('/login/neoenergia');
  }
}
