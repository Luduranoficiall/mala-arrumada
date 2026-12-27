// Lógica pura do puzzle: sem DOM, sem I/O. Encaixe em grade discreta (estilo
// Tetris de inventário) em vez de física contínua — colisão é checagem de
// célula sobreposta, não simulação. Ver README, seção "Como funciona".

export interface Celula {
  linha: number;
  coluna: number;
}

export type Forma = readonly Celula[];

export interface DefinicaoItem {
  id: string;
  nome: string;
  emoji: string;
  formaBase: Forma;
}

export interface Posicao {
  linha: number;
  coluna: number;
}

export interface ItemInstancia {
  itemId: string;
  defId: string;
  rotacao: 0 | 1 | 2 | 3;
  posicao: Posicao | null; // null = ainda na bandeja, não colocado na mala
}

export interface EstadoJogo {
  larguraGrade: number;
  alturaGrade: number;
  itens: ItemInstancia[];
  fase: 'jogando' | 'vitoria';
}

export const LARGURA_GRADE = 8;
export const ALTURA_GRADE = 6;

export type Dificuldade = 'facil' | 'medio' | 'dificil' | 'hard';

export interface ConfigDificuldade {
  nome: string;
  larguraGrade: number;
  alturaGrade: number;
  tempoSegundos: number | null; // null = sem cronômetro
  explicacao: string;
}

// Médio é exatamente o jogo que sempre esteve no ar: mala 8x6, sem cronômetro.
// A mala 8x5 do Hard é solucionável com os 8 itens atuais (provado por busca).
export const CONFIG_DIFICULDADE: Record<Dificuldade, ConfigDificuldade> = {
  facil: {
    nome: 'Fácil', larguraGrade: 9, alturaGrade: 6, tempoSegundos: null,
    explicacao: 'Mala maior (9x6) e sem cronômetro.',
  },
  medio: {
    nome: 'Médio', larguraGrade: 8, alturaGrade: 6, tempoSegundos: null,
    explicacao: 'Mala clássica (8x6), sem cronômetro: o jogo de sempre.',
  },
  dificil: {
    nome: 'Difícil', larguraGrade: 8, alturaGrade: 6, tempoSegundos: 180,
    explicacao: 'Mala clássica (8x6) com cronômetro de 3 minutos.',
  },
  hard: {
    nome: 'Hard', larguraGrade: 8, alturaGrade: 5, tempoSegundos: 120,
    explicacao: 'Mala menor (8x5) com cronômetro de 2 minutos.',
  },
};

export const DEFINICOES_ITENS: readonly DefinicaoItem[] = [
  { id: 'camiseta', nome: 'Camiseta', emoji: '👕', formaBase: [{ linha: 0, coluna: 0 }, { linha: 0, coluna: 1 }, { linha: 1, coluna: 0 }, { linha: 1, coluna: 1 }] },
  { id: 'tenis', nome: 'Tênis', emoji: '👟', formaBase: [{ linha: 0, coluna: 0 }, { linha: 1, coluna: 0 }, { linha: 2, coluna: 0 }, { linha: 2, coluna: 1 }] },
  { id: 'livro', nome: 'Livro', emoji: '📚', formaBase: [{ linha: 0, coluna: 0 }, { linha: 0, coluna: 1 }, { linha: 0, coluna: 2 }] },
  { id: 'guarda-chuva', nome: 'Guarda-chuva', emoji: '☂️', formaBase: [{ linha: 0, coluna: 0 }, { linha: 1, coluna: 0 }, { linha: 2, coluna: 0 }] },
  { id: 'necessaire', nome: 'Nécessaire', emoji: '🧴', formaBase: [{ linha: 0, coluna: 1 }, { linha: 0, coluna: 2 }, { linha: 1, coluna: 0 }, { linha: 1, coluna: 1 }] },
  { id: 'meias', nome: 'Meias', emoji: '🧦', formaBase: [{ linha: 0, coluna: 0 }, { linha: 0, coluna: 1 }, { linha: 0, coluna: 2 }, { linha: 1, coluna: 1 }] },
  { id: 'toalha', nome: 'Toalha', emoji: '🏖️', formaBase: [{ linha: 0, coluna: 0 }, { linha: 0, coluna: 1 }] },
  { id: 'bone', nome: 'Boné', emoji: '🧢', formaBase: [{ linha: 0, coluna: 0 }] },
];

export function definicaoPorId(defId: string): DefinicaoItem {
  const def = DEFINICOES_ITENS.find((d) => d.id === defId);
  if (!def) {
    throw new Error(`Definição de item desconhecida: ${defId}`);
  }
  return def;
}

/** Rotaciona uma forma 90° no sentido horário e normaliza pra origem (0,0). */
export function rotacionarForma(forma: Forma): Forma {
  const semRotacao = forma.map((c) => ({ linha: c.coluna, coluna: -c.linha }));
  const minLinha = Math.min(...semRotacao.map((c) => c.linha));
  const minColuna = Math.min(...semRotacao.map((c) => c.coluna));
  return semRotacao.map((c) => ({ linha: c.linha - minLinha, coluna: c.coluna - minColuna }));
}

export function formaComRotacao(formaBase: Forma, rotacao: 0 | 1 | 2 | 3): Forma {
  let forma = formaBase;
  for (let i = 0; i < rotacao; i++) {
    forma = rotacionarForma(forma);
  }
  return forma;
}

/** Células absolutas ocupadas por um item, dada sua posição e rotação atuais. */
export function celulasOcupadas(item: Pick<ItemInstancia, 'defId' | 'rotacao' | 'posicao'>): Celula[] {
  if (!item.posicao) return [];
  const forma = formaComRotacao(definicaoPorId(item.defId).formaBase, item.rotacao);
  return forma.map((c) => ({ linha: item.posicao!.linha + c.linha, coluna: item.posicao!.coluna + c.coluna }));
}

function dentroDaGrade(celula: Celula, largura: number, altura: number): boolean {
  return celula.linha >= 0 && celula.linha < altura && celula.coluna >= 0 && celula.coluna < largura;
}

/**
 * Verifica se uma forma cabe na grade a partir de uma posição, sem sair dos
 * limites e sem sobrepor nenhum outro item já colocado (ignorando o próprio
 * item, útil ao mover um item que já está na mala).
 */
export function posicaoLivre(
  estado: EstadoJogo,
  forma: Forma,
  posicao: Posicao,
  ignorarItemId?: string,
): boolean {
  const ocupadas = new Set<string>();
  for (const item of estado.itens) {
    if (item.itemId === ignorarItemId) continue;
    for (const celula of celulasOcupadas(item)) {
      ocupadas.add(`${celula.linha}:${celula.coluna}`);
    }
  }

  for (const offset of forma) {
    const celula = { linha: posicao.linha + offset.linha, coluna: posicao.coluna + offset.coluna };
    if (!dentroDaGrade(celula, estado.larguraGrade, estado.alturaGrade)) return false;
    if (ocupadas.has(`${celula.linha}:${celula.coluna}`)) return false;
  }
  return true;
}

function recalcularFase(estado: EstadoJogo): EstadoJogo['fase'] {
  return estado.itens.every((item) => item.posicao !== null) ? 'vitoria' : 'jogando';
}

/**
 * Move um item pra uma posição (colocando na mala) ou de volta pra bandeja
 * (posicao null). Se a posição for inválida (fora da grade ou sobrepondo
 * outro item), o estado volta sem alteração — mesmo padrão de "decisão
 * ignorada" dos outros jogos do portfólio.
 */
export function moverItem(estado: EstadoJogo, itemId: string, posicao: Posicao | null): EstadoJogo {
  const item = estado.itens.find((i) => i.itemId === itemId);
  if (!item) return estado;

  if (posicao === null) {
    const itens = estado.itens.map((i) => (i.itemId === itemId ? { ...i, posicao: null } : i));
    return { ...estado, itens, fase: recalcularFase({ ...estado, itens }) };
  }

  const forma = formaComRotacao(definicaoPorId(item.defId).formaBase, item.rotacao);
  if (!posicaoLivre(estado, forma, posicao, itemId)) {
    return estado;
  }

  const itens = estado.itens.map((i) => (i.itemId === itemId ? { ...i, posicao } : i));
  return { ...estado, itens, fase: recalcularFase({ ...estado, itens }) };
}

/**
 * Gira um item 90°. Na bandeja, sempre funciona (ainda não ocupa grade). Já
 * colocado, só gira se a nova orientação continuar cabendo no lugar; senão,
 * o giro é ignorado e o item continua na orientação anterior.
 */
export function girarItem(estado: EstadoJogo, itemId: string): EstadoJogo {
  const item = estado.itens.find((i) => i.itemId === itemId);
  if (!item) return estado;

  const novaRotacao = ((item.rotacao + 1) % 4) as 0 | 1 | 2 | 3;

  if (item.posicao === null) {
    const itens = estado.itens.map((i) => (i.itemId === itemId ? { ...i, rotacao: novaRotacao } : i));
    return { ...estado, itens };
  }

  const novaForma = formaComRotacao(definicaoPorId(item.defId).formaBase, novaRotacao);
  if (!posicaoLivre(estado, novaForma, item.posicao, itemId)) {
    return estado;
  }

  const itens = estado.itens.map((i) => (i.itemId === itemId ? { ...i, rotacao: novaRotacao } : i));
  return { ...estado, itens };
}

export function criarJogo(dificuldade: Dificuldade = 'medio'): EstadoJogo {
  const cfg = CONFIG_DIFICULDADE[dificuldade];
  const itens: ItemInstancia[] = DEFINICOES_ITENS.map((def) => ({
    itemId: def.id,
    defId: def.id,
    rotacao: 0,
    posicao: null,
  }));

  return {
    larguraGrade: cfg.larguraGrade,
    alturaGrade: cfg.alturaGrade,
    itens,
    fase: 'jogando',
  };
}

export function totalItens(estado: EstadoJogo): number {
  return estado.itens.length;
}

export function totalColocados(estado: EstadoJogo): number {
  return estado.itens.filter((i) => i.posicao !== null).length;
}
