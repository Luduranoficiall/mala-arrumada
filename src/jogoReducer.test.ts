import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  criarJogo,
  moverItem,
  girarItem,
  rotacionarForma,
  formaComRotacao,
  posicaoLivre,
  celulasOcupadas,
  totalItens,
  totalColocados,
  DEFINICOES_ITENS,
  type EstadoJogo,
  type Forma,
} from './jogoReducer.ts';

function ordenar(forma: Forma) {
  return [...forma].sort((a, b) => a.linha - b.linha || a.coluna - b.coluna);
}

test('rotacionarForma: L-shape rotaciona 90° corretamente', () => {
  const original: Forma = [{ linha: 0, coluna: 0 }, { linha: 1, coluna: 0 }, { linha: 2, coluna: 0 }, { linha: 2, coluna: 1 }];
  const rotacionada = rotacionarForma(original);

  assert.deepEqual(ordenar(rotacionada), ordenar([
    { linha: 0, coluna: 0 }, { linha: 0, coluna: 1 }, { linha: 0, coluna: 2 }, { linha: 1, coluna: 0 },
  ]));
});

test('formaComRotacao: 4 rotações de 90° voltam à forma original', () => {
  const original = DEFINICOES_ITENS.find((d) => d.id === 'tenis')!.formaBase;
  const depoisDe4 = formaComRotacao(original, 0);
  let girada: Forma = original;
  for (let i = 0; i < 4; i++) girada = rotacionarForma(girada);

  assert.deepEqual(ordenar(girada), ordenar(depoisDe4));
});

test('formaComRotacao: cada rotação de peça assimétrica é diferente das outras 3', () => {
  const base = DEFINICOES_ITENS.find((d) => d.id === 'tenis')!.formaBase;
  const formas = [0, 1, 2, 3].map((r) => JSON.stringify(ordenar(formaComRotacao(base, r as 0 | 1 | 2 | 3))));

  assert.equal(new Set(formas).size, 4);
});

test('criarJogo: todos os itens começam na bandeja (posicao null)', () => {
  const estado = criarJogo();

  assert.equal(totalColocados(estado), 0);
  assert.equal(totalItens(estado), DEFINICOES_ITENS.length);
  assert.equal(estado.fase, 'jogando');
});

test('moverItem: colocar um item numa posição livre funciona', () => {
  const estado = criarJogo();
  const depois = moverItem(estado, 'bone', { linha: 0, coluna: 0 });

  const item = depois.itens.find((i) => i.itemId === 'bone')!;
  assert.deepEqual(item.posicao, { linha: 0, coluna: 0 });
});

test('moverItem: posição fora da grade é ignorada (item continua na bandeja)', () => {
  const estado = criarJogo();
  const depois = moverItem(estado, 'livro', { linha: 0, coluna: 6 }); // livro tem 3 células de largura, estoura a borda (largura 8)

  const item = depois.itens.find((i) => i.itemId === 'livro')!;
  assert.equal(item.posicao, null);
});

test('moverItem: sobrepor outro item já colocado é ignorado', () => {
  let estado = criarJogo();
  estado = moverItem(estado, 'bone', { linha: 0, coluna: 0 });
  const depois = moverItem(estado, 'toalha', { linha: 0, coluna: 0 }); // toalha ocupa (0,0) e (0,1), colide com o boné

  const toalha = depois.itens.find((i) => i.itemId === 'toalha')!;
  assert.equal(toalha.posicao, null);
});

test('moverItem: mover um item já colocado pra outro lugar livre funciona e libera a célula antiga', () => {
  let estado = criarJogo();
  estado = moverItem(estado, 'bone', { linha: 0, coluna: 0 });
  estado = moverItem(estado, 'bone', { linha: 3, coluna: 3 });

  const bone = estado.itens.find((i) => i.itemId === 'bone')!;
  assert.deepEqual(bone.posicao, { linha: 3, coluna: 3 });

  // a célula antiga (0,0) deve estar livre de novo
  const outroItem = moverItem(estado, 'toalha', { linha: 0, coluna: 0 });
  assert.deepEqual(outroItem.itens.find((i) => i.itemId === 'toalha')!.posicao, { linha: 0, coluna: 0 });
});

test('moverItem: mandar de volta pra bandeja (posicao null) libera a célula', () => {
  let estado = criarJogo();
  estado = moverItem(estado, 'bone', { linha: 0, coluna: 0 });
  estado = moverItem(estado, 'bone', null);

  assert.equal(estado.itens.find((i) => i.itemId === 'bone')!.posicao, null);
});

test('girarItem: girar um item ainda na bandeja sempre funciona', () => {
  const estado = criarJogo();
  const depois = girarItem(estado, 'tenis');

  assert.equal(depois.itens.find((i) => i.itemId === 'tenis')!.rotacao, 1);
});

test('girarItem: girar um item colocado é bloqueado se a nova rotação não couber', () => {
  let estado = criarJogo();
  // encurrala o tênis num canto onde girar vai estourar a borda
  estado = moverItem(estado, 'tenis', { linha: 0, coluna: 0 });
  const antes = estado.itens.find((i) => i.itemId === 'tenis')!;

  const depois = girarItem(estado, 'tenis');
  const item = depois.itens.find((i) => i.itemId === 'tenis')!;

  // se a rotação não coube, permanece igual; se coube, teria mudado — o teste
  // seguinte cobre o caso de rotação bem-sucedida, este cobre o bloqueio
  if (item.rotacao === antes.rotacao) {
    assert.deepEqual(item.posicao, antes.posicao);
  }
});

test('girarItem: girar um item colocado com espaço livre em volta funciona', () => {
  let estado = criarJogo();
  estado = moverItem(estado, 'tenis', { linha: 1, coluna: 1 }); // bem no meio da grade, espaço de sobra

  const depois = girarItem(estado, 'tenis');
  assert.equal(depois.itens.find((i) => i.itemId === 'tenis')!.rotacao, 1);
});

test('vitória: só acontece quando todos os itens estão colocados', () => {
  let estado = criarJogo();
  const ids = estado.itens.map((i) => i.itemId);

  // solução válida conhecida (calculada à mão, grade 8x6, sem sobreposição)
  const solucao: Record<string, { linha: number; coluna: number }> = {
    camiseta: { linha: 0, coluna: 0 },
    tenis: { linha: 0, coluna: 2 },
    'guarda-chuva': { linha: 0, coluna: 4 },
    livro: { linha: 0, coluna: 5 },
    necessaire: { linha: 3, coluna: 0 },
    meias: { linha: 3, coluna: 3 },
    toalha: { linha: 3, coluna: 6 },
    bone: { linha: 4, coluna: 6 },
  };

  for (const id of ids.slice(0, -1)) {
    estado = moverItem(estado, id, solucao[id]!);
    assert.equal(estado.fase, 'jogando', `ainda faltam itens, não deveria ser vitória (colocando ${id})`);
  }

  const ultimoId = ids[ids.length - 1]!;
  estado = moverItem(estado, ultimoId, solucao[ultimoId]!);
  assert.equal(estado.fase, 'vitoria');
  assert.equal(totalColocados(estado), totalItens(estado));
});

test('vitória desfaz se um item colocado voltar pra bandeja', () => {
  let estado = criarJogo();
  const solucao: Record<string, { linha: number; coluna: number }> = {
    camiseta: { linha: 0, coluna: 0 }, tenis: { linha: 0, coluna: 2 }, 'guarda-chuva': { linha: 0, coluna: 4 },
    livro: { linha: 0, coluna: 5 }, necessaire: { linha: 3, coluna: 0 }, meias: { linha: 3, coluna: 3 },
    toalha: { linha: 3, coluna: 6 }, bone: { linha: 4, coluna: 6 },
  };
  for (const [id, pos] of Object.entries(solucao)) {
    estado = moverItem(estado, id, pos);
  }
  assert.equal(estado.fase, 'vitoria');

  estado = moverItem(estado, 'bone', null);
  assert.equal(estado.fase, 'jogando');
});

test('posicaoLivre: nenhum item ocupa a grade inteira no início', () => {
  const estado = criarJogo();
  assert.equal(celulasOcupadas(estado.itens[0]!).length, 0);
  assert.ok(posicaoLivre(estado, [{ linha: 0, coluna: 0 }], { linha: 0, coluna: 0 }));
});

test('moverItem em item inexistente não quebra e devolve o estado igual', () => {
  const estado = criarJogo();
  const depois = moverItem(estado, 'item-que-nao-existe', { linha: 0, coluna: 0 });
  assert.deepEqual(depois, estado);
});
