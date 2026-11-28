import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { AuthService } from '../../core/auth/auth.service';
import { LinkNav, SiteHeaderComponent } from '../../shared/layout/site-header.component';
import { SiteFooterComponent } from '../../shared/layout/site-footer.component';

/** Painel dedicado ao perfil ROLE_ANALISTA no escopo MVP acadêmico. */
@Component({
  selector: 'app-analista-page',
  standalone: true,
  imports: [RouterLink, SiteHeaderComponent, SiteFooterComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-site-header [usoInterno]="true" [links]="links">
      <div class="acoes-topo">
        <span class="perfil-tag"><span class="ms" aria-hidden="true">badge</span> {{ usuario()?.nome || 'Analista' }}</span>
        <button type="button" class="sair" (click)="sair()"><span class="ms" aria-hidden="true">logout</span> Sair</button>
      </div>
    </app-site-header>

    <main class="container">
      <header class="cabecalho">
        <p class="etiqueta">ÁREA DO ANALISTA NEOENERGIA</p>
        <h1>Área do Analista Neoenergia</h1>
        <p class="subtitulo">Acompanhe projetos submetidos e consulte as normas técnicas de referência da Neoenergia Pernambuco.</p>
      </header>

      <section class="aviso-mvp" role="status" aria-label="Aviso de escopo MVP acadêmico">
        <span class="ms" aria-hidden="true">info</span>
        <div>
          <h2>Escopo MVP acadêmico</h2>
          <p>A fila completa de aprovação, parecer técnico e autenticação SSO corporativa está prevista para a próxima fase do NeoGuide. Nesta entrega MVP, você pode consultar as normas técnicas vigentes e visualizar os projetos cadastrados.</p>
        </div>
      </section>

      <section class="atalhos" aria-label="Atalhos disponíveis para o analista">
        <a routerLink="/normas" class="ng-card cartao">
          <span class="cartao__icone"><span class="ms" aria-hidden="true">menu_book</span></span>
          <h3>Consultar normas técnicas</h3>
          <p>Acesse a DIS-NOR-053, DIS-NOR-030 e tabelas de fatores de demanda utilizadas na validação.</p>
          <span class="cartao__link">Abrir normas <span class="ms" aria-hidden="true">arrow_forward</span></span>
        </a>

        <a routerLink="/meus-projetos" class="ng-card cartao">
          <span class="cartao__icone"><span class="ms" aria-hidden="true">folder_open</span></span>
          <h3>Visualizar projetos</h3>
          <p>Inspecione os projetos cadastrados, etapas de cálculo e memoriais técnicos gerados.</p>
          <span class="cartao__link">Abrir projetos <span class="ms" aria-hidden="true">arrow_forward</span></span>
        </a>
      </section>
    </main>

    <app-site-footer [links]="['Suporte interno', 'Políticas e Avisos de Privacidade']" />
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-height: 100dvh; background: var(--ng-creme, #f8faf8); }
    app-site-header { background: var(--ng-verde); }
    .acoes-topo { display: flex; align-items: center; gap: 16px; color: white; font-size: 14px; }
    .perfil-tag { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; }
    .perfil-tag .ms, .sair .ms { font-size: 18px; }
    .sair {
      display: inline-flex; align-items: center; gap: 4px;
      border: 1px solid rgba(255, 255, 255, 0.5); border-radius: 999px;
      padding: 6px 14px; background: transparent; color: white; font: 600 13px var(--ng-fonte); cursor: pointer;
    }
    .sair:hover { background: rgba(255, 255, 255, 0.12); }

    .container { flex: 1; width: min(960px, 100%); margin: 0 auto; padding: 40px 24px 64px; display: flex; flex-direction: column; gap: 24px; }
    .etiqueta { font-size: 12px; font-weight: 700; letter-spacing: 0.8px; color: var(--ng-verde-escuro); margin: 0 0 8px; }
    h1 { margin: 0; font-size: clamp(24px, 3vw, 32px); color: var(--ng-texto); }
    .subtitulo { margin: 8px 0 0; font-size: 15px; line-height: 22px; color: var(--ng-texto-2); }

    .aviso-mvp {
      display: flex; gap: 14px; align-items: flex-start;
      padding: 18px 20px; border: 1px solid #cce6d8; border-radius: 8px;
      background: #eef8f2; color: var(--ng-texto);
    }
    .aviso-mvp .ms { color: var(--ng-verde-escuro); font-size: 22px; flex-shrink: 0; margin-top: 2px; }
    .aviso-mvp h2 { margin: 0 0 4px; font-size: 15px; font-weight: 700; color: var(--ng-verde-escuro); }
    .aviso-mvp p { margin: 0; font-size: 14px; line-height: 20px; color: var(--ng-texto-2); }

    .atalhos { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 20px; }
    .cartao {
      padding: 24px; text-decoration: none; color: inherit;
      display: flex; flex-direction: column; gap: 10px;
      transition: border-color 0.15s ease, transform 0.15s ease;
    }
    .cartao:hover { border-color: var(--ng-verde); transform: translateY(-1px); }
    .cartao__icone {
      width: 44px; height: 44px; border-radius: 50%;
      display: inline-flex; align-items: center; justify-content: center;
      background: #e8f5ee; color: var(--ng-verde-escuro);
    }
    .cartao h3 { margin: 4px 0 0; font-size: 18px; color: var(--ng-texto); }
    .cartao p { margin: 0; font-size: 14px; line-height: 20px; color: var(--ng-texto-2); flex: 1; }
    .cartao__link {
      margin-top: 8px; display: inline-flex; align-items: center; gap: 6px;
      font-size: 14px; font-weight: 600; color: var(--ng-verde-escuro);
    }
    .cartao__link .ms { font-size: 18px; }
  `,
})
export class AnalistaPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly usuario = this.auth.usuario;
  readonly links: LinkNav[] = [
    { rotulo: 'Área do Analista', rota: '/analista' },
    { rotulo: 'Normas', rota: '/normas' },
    { rotulo: 'Projetos', rota: '/meus-projetos' },
  ];

  sair(): void {
    this.auth.sair();
    void this.router.navigateByUrl('/login/neoenergia');
  }
}
