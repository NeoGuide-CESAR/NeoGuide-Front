import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NeoMensagemComponent, renderizarMarkdownSeguro } from './neo-mensagem.component';
import { Mensagem } from '../../core/neo/neo.model';

describe('NeoMensagemComponent e renderizarMarkdownSeguro', () => {
  let fixture: ComponentFixture<NeoMensagemComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NeoMensagemComponent],
      providers: [provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(NeoMensagemComponent);
  });

  function renderizar(texto: string): HTMLElement {
    const mensagem: Mensagem = { id: 'm1', autor: 'neo', texto };
    fixture.componentRef.setInput('mensagem', mensagem);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('converte negrito, itálico, código inline, listas e quebras de linha sem deixar ** literais', () => {
    const texto = [
      'Conforme **DIS-NOR-053**, use *fator de demanda* e código `FD-01`.',
      'Segunda linha do mesmo parágrafo.',
      '',
      '- Item **um**',
      '* Item *dois*',
      '',
      '1. Primeiro passo',
      '2. Segundo passo',
    ].join('\n');

    const root = renderizar(texto);
    const md = root.querySelector('.conteudo-md')!;

    expect(md.textContent).not.toContain('**');
    expect(md.querySelector('strong')?.textContent).toBe('DIS-NOR-053');
    expect(md.querySelector('em')?.textContent).toBe('fator de demanda');
    expect(md.querySelector('code')?.textContent).toBe('FD-01');
    expect(md.querySelector('p br')).not.toBeNull();
    expect(Array.from(md.querySelectorAll('ul li')).map((li) => li.textContent)).toEqual(['Item um', 'Item dois']);
    expect(Array.from(md.querySelectorAll('ol li')).map((li) => li.textContent)).toEqual(['Primeiro passo', 'Segundo passo']);
  });

  it('escapa HTML malicioso antes de formatar para evitar XSS', () => {
    const malicioso = 'Teste <script>alert("xss")</script> e <img src=x onerror=alert(1)> com **negrito**';
    const html = renderizarMarkdownSeguro(malicioso);
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;script&gt;');

    const root = renderizar(malicioso);
    expect(root.querySelector('script')).toBeNull();
    expect(root.querySelector('img')).toBeNull();
    expect(root.querySelector('.conteudo-md strong')?.textContent).toBe('negrito');
    expect(root.querySelector('.conteudo-md')?.textContent).toContain('<script>alert("xss")</script>');
  });

  it('BUG-R3-01: renderiza cabeçalhos Markdown (h4), regra horizontal (hr) e fórmulas LaTeX inline sem afetar moeda', () => {
    const texto = [
      '### Fatores de demanda',
      'Use $F_c$, $F_r$, $D_{total}$ em $kVA$ e potência $x^2$.',
      '---',
      'Multa prevista de R$ 100,00 ou R$ 200,00 em caso de atraso.',
    ].join('\n');

    const root = renderizar(texto);
    const md = root.querySelector('.conteudo-md')!;

    expect(md.querySelector('h4')?.textContent).toBe('Fatores de demanda');
    expect(md.querySelector('hr')).not.toBeNull();
    expect(md.textContent).not.toContain('###');
    expect(md.textContent).not.toContain('---');

    const formulas = Array.from(md.querySelectorAll('.formula'));
    expect(formulas.length).toBe(5);
    expect(formulas[0].innerHTML).toBe('F<sub>c</sub>');
    expect(formulas[1].innerHTML).toBe('F<sub>r</sub>');
    expect(formulas[2].innerHTML).toBe('D<sub>total</sub>');
    expect(formulas[3].innerHTML).toBe('kVA');
    expect(formulas[4].innerHTML).toBe('x<sup>2</sup>');

    expect(md.textContent).toContain('R$ 100,00');
    expect(md.textContent).toContain('R$ 200,00');
  });

  it('BUG-R3-01: mantém proteção XSS dentro de cabeçalhos e fórmulas LaTeX inline', () => {
    const malicioso = '### <img src=x onerror=alert(1)>\n$<script>alert(1)</script>_{x}$';
    const html = renderizarMarkdownSeguro(malicioso);
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img');

    const root = renderizar(malicioso);
    expect(root.querySelector('script')).toBeNull();
    expect(root.querySelector('img')).toBeNull();
    expect(root.querySelector('.conteudo-md h4')?.textContent).toContain('<img src=x onerror=alert(1)>');
  });
});
