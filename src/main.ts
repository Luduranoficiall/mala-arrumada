import {
  criarJogo,
  moverItem,
  girarItem,
  formaComRotacao,
  definicaoPorId,
  totalItens,
  totalColocados,
  type EstadoJogo,
  type ItemInstancia,
  type Forma,
} from './jogoReducer.js';

const TAMANHO_CELULA = 40; // px — precisa bater com --celula no styles.css

const CORES_POR_DEF: Record<string, string> = {
  camiseta: '#f5b1c4',
  tenis: '#a7d8de',
  livro: '#f7cf8b',
  'guarda-chuva': '#b5c9f2',
  necessaire: '#c9b7f0',
  meias: '#f2a97e',
  toalha: '#9fd8b0',
  bone: '#e5e090',
};

function bboxDaForma(forma: Forma): { linhas: number; colunas: number } {
  const maxLinha = Math.max(...forma.map((c) => c.linha));
  const maxColuna = Math.max(...forma.map((c) => c.coluna));
  return { linhas: maxLinha + 1, colunas: maxColuna + 1 };
}

function montarPeca(item: ItemInstancia): HTMLElement {
  const def = definicaoPorId(item.defId);
  const forma = formaComRotacao(def.formaBase, item.rotacao);
  const { linhas, colunas } = bboxDaForma(forma);
  const ocupadas = new Set(forma.map((c) => `${c.linha}:${c.coluna}`));

  const peca = document.createElement('div');
  peca.className = 'peca';
  peca.dataset['itemId'] = item.itemId;
  peca.style.gridTemplateColumns = `repeat(${colunas}, ${TAMANHO_CELULA}px)`;
  peca.style.gridTemplateRows = `repeat(${linhas}, ${TAMANHO_CELULA}px)`;
  peca.style.width = `${colunas * TAMANHO_CELULA}px`;
  peca.style.height = `${linhas * TAMANHO_CELULA}px`;

  for (let linha = 0; linha < linhas; linha++) {
    for (let coluna = 0; coluna < colunas; coluna++) {
      const celula = document.createElement('div');
      if (ocupadas.has(`${linha}:${coluna}`)) {
        celula.className = 'celula-peca preenchida';
        celula.style.background = CORES_POR_DEF[item.defId] ?? '#ccc';
      } else {
        celula.className = 'celula-peca';
      }
      peca.appendChild(celula);
    }
  }

  const emoji = document.createElement('span');
  emoji.className = 'peca-emoji';
  emoji.textContent = def.emoji;
  peca.appendChild(emoji);

  if (item.posicao) {
    peca.style.gridColumn = `${item.posicao.coluna + 1} / span ${colunas}`;
    peca.style.gridRow = `${item.posicao.linha + 1} / span ${linhas}`;
  }

  return peca;
}

class Jogo {
  private estado: EstadoJogo = criarJogo();

  private arrastando: { itemId: string; inicioX: number; inicioY: number; moveu: boolean } | null = null;
  private elFantasma: HTMLElement | null = null;

  private readonly elMala: HTMLElement;
  private readonly elBandeja: HTMLElement;
  private readonly elProgresso: HTMLElement;
  private readonly elTelaFim: HTMLElement;

  constructor() {
    this.elMala = obrigatorio('mala');
    this.elBandeja = obrigatorio('bandeja');
    this.elProgresso = obrigatorio('progresso');
    this.elTelaFim = obrigatorio('tela-fim');

    this.elMala.style.gridTemplateColumns = `repeat(${this.estado.larguraGrade}, ${TAMANHO_CELULA}px)`;
    this.elMala.style.gridTemplateRows = `repeat(${this.estado.alturaGrade}, ${TAMANHO_CELULA}px)`;
    for (let i = 0; i < this.estado.larguraGrade * this.estado.alturaGrade; i++) {
      const fundo = document.createElement('div');
      fundo.className = 'celula-fundo';
      this.elMala.appendChild(fundo);
    }

    document.getElementById('btn-reiniciar')?.addEventListener('click', () => {
      this.estado = criarJogo();
      this.elTelaFim.hidden = true;
      this.renderizar();
    });

    window.addEventListener('pointermove', (e) => this.moverArrasto(e));
    window.addEventListener('pointerup', (e) => this.soltarArrasto(e));

    this.renderizar();
  }

  private iniciarArrasto(itemId: string, evento: PointerEvent): void {
    this.arrastando = { itemId, inicioX: evento.clientX, inicioY: evento.clientY, moveu: false };
  }

  private moverArrasto(evento: PointerEvent): void {
    if (!this.arrastando) return;
    const dx = evento.clientX - this.arrastando.inicioX;
    const dy = evento.clientY - this.arrastando.inicioY;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
      this.arrastando.moveu = true;
    }

    if (this.arrastando.moveu) {
      if (!this.elFantasma) {
        const item = this.estado.itens.find((i) => i.itemId === this.arrastando!.itemId);
        if (!item) return;
        this.elFantasma = montarPeca(item);
        this.elFantasma.classList.add('fantasma');
        this.elFantasma.style.position = 'fixed';
        this.elFantasma.style.pointerEvents = 'none';
        this.elFantasma.style.zIndex = '1000';
        document.body.appendChild(this.elFantasma);
      }
      this.elFantasma.style.left = `${evento.clientX - TAMANHO_CELULA / 2}px`;
      this.elFantasma.style.top = `${evento.clientY - TAMANHO_CELULA / 2}px`;
    }
  }

  private soltarArrasto(evento: PointerEvent): void {
    if (!this.arrastando) return;
    const { itemId, moveu } = this.arrastando;
    this.arrastando = null;

    if (this.elFantasma) {
      this.elFantasma.remove();
      this.elFantasma = null;
    }

    if (!moveu) {
      this.estado = girarItem(this.estado, itemId);
      this.renderizar();
      return;
    }

    const retangulo = this.elMala.getBoundingClientRect();
    const dentroDaMala =
      evento.clientX >= retangulo.left &&
      evento.clientX <= retangulo.right &&
      evento.clientY >= retangulo.top &&
      evento.clientY <= retangulo.bottom;

    if (!dentroDaMala) {
      this.estado = moverItem(this.estado, itemId, null);
      this.renderizar();
      return;
    }

    const coluna = Math.floor((evento.clientX - retangulo.left) / TAMANHO_CELULA);
    const linha = Math.floor((evento.clientY - retangulo.top) / TAMANHO_CELULA);
    this.estado = moverItem(this.estado, itemId, { linha, coluna });
    this.renderizar();
  }

  private ligarArrasto(peca: HTMLElement, itemId: string): void {
    peca.addEventListener('pointerdown', (evento) => {
      evento.preventDefault();
      this.iniciarArrasto(itemId, evento);
    });
  }

  private renderizar(): void {
    this.elMala.querySelectorAll('.peca').forEach((el) => el.remove());
    this.elBandeja.innerHTML = '';

    for (const item of this.estado.itens) {
      const peca = montarPeca(item);
      this.ligarArrasto(peca, item.itemId);
      if (item.posicao) {
        this.elMala.appendChild(peca);
      } else {
        this.elBandeja.appendChild(peca);
      }
    }

    this.elProgresso.textContent = `${totalColocados(this.estado)} / ${totalItens(this.estado)} itens na mala`;

    if (this.estado.fase === 'vitoria') {
      this.elTelaFim.hidden = false;
    }
  }
}

function obrigatorio(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`Elemento #${id} não encontrado no HTML.`);
  }
  return el;
}

new Jogo();
