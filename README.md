# Mala Arrumada

Puzzle cozy de encaixe: arrasta cada item (roupa, calçado, livro...) pra dentro da mala antes
da viagem, girando quando precisar, até tudo caber sem sobrepor nada. Joga direto no navegador,
sem download, no celular ou no desktop.

TypeScript puro, sem framework e sem motor de física: o encaixe é resolvido como um Tetris de
inventário — grade discreta e colisão por célula sobreposta, não simulação contínua. Isso
mantém a "polida" visual (cor, emoji, arrasto suave) sem depender de um editor gráfico pra
tunar física, que não existe neste ambiente de desenvolvimento.

## Índice

- [Como jogar](#como-jogar)
- [Como rodar localmente](#como-rodar-localmente)
- [Como funciona](#como-funciona)
- [Arquitetura](#arquitetura)
- [Testes](#testes)
- [Estrutura de arquivos](#estrutura-de-arquivos)
- [Deploy](#deploy)
- [O que é MVP de propósito](#o-que-é-mvp-de-propósito)

## Como jogar

- Arraste um item da bandeja pra dentro da mala.
- Toque rápido (sem arrastar) num item gira ele 90°.
- Arraste um item de volta pra fora da mala pra desfazer.
- Termina quando os 8 itens estiverem dentro da mala, sem sobrepor.

## Como rodar localmente

Requer Node 18+.

```bash
npm install
npm run build              # compila src/*.ts -> dist/ e copia index.html + styles.css pra lá
cd dist && python3 -m http.server 8080
```

Abre `http://localhost:8080`.

## Como funciona

8 itens de formato fixo (peças poliminó: quadrado, L, I, T, S e formas simples), numa grade de
8x6 células. Cada peça pode ser girada em 4 orientações. Colocar um item só funciona se todas
as células da peça, na posição e rotação atuais, caberem dentro da grade e não sobrepuserem
nenhuma célula já ocupada por outro item — senão, o movimento é ignorado, mesmo padrão de
"decisão ignorada" dos outros jogos do portfólio.

## Arquitetura

```
index.html + styles.css     shell da página, sem framework
  |
  v
src/main.ts                  DOM: monta cada peça (grade interna de células, cor, emoji),
  |                           arrasto (Pointer Events), tap-pra-girar, HUD de progresso
  v
src/jogoReducer.ts             lógica pura: rotacionarForma, posicaoLivre, moverItem,
                                girarItem — sem DOM, determinístico, sem física
```

`moverItem` e `girarItem` são funções puras: recebem o estado atual e devolvem um novo estado,
sem mutar nada. A rotação de uma peça é geometria pura (transformação de coordenadas + normalização),
e a checagem de colisão é um `Set` de células ocupadas — nenhuma das duas depende de motor de
física ou de biblioteca externa.

O arrasto usa a Pointer Events API (mesma técnica do `cartas-da-masmorra`, o primeiro jogo
construído do zero do portfólio): um único caminho de código pra mouse, toque e caneta. Um
movimento pequeno vira giro (tap), um movimento maior vira arrasto — sem precisar de gesto
diferente pra cada plataforma.

## Testes

```bash
npm run typecheck        # typecheck do código de produção (exclui testes)
npm run typecheck:tests  # typecheck dos arquivos de teste (tsconfig separado)
npm test                 # roda os testes
```

`jogoReducer.test.ts` cobre: rotação geométrica de peça assimétrica (e que 4 rotações voltam à
forma original), colocar item em posição livre, posição fora da grade ignorada, sobreposição
com outro item ignorada, mover um item já colocado pra outro lugar livre (e que libera a célula
antiga), mandar de volta pra bandeja libera a célula, girar item na bandeja sempre funciona,
girar item colocado é bloqueado se a nova rotação não couber, vitória só quando os 8 itens estão
colocados (com uma solução completa calculada à mão), e que a vitória desfaz se um item sair da
mala depois de vencer.

Testado manualmente também com Playwright headless (Chromium), incluindo colocar os 8 itens na
mesma solução conhecida via arrasto de mouse simulado de ponta a ponta. **Bug real encontrado
nesse teste**: o `<body>` usa flexbox pra centralizar a página verticalmente, e como a bandeja
encolhia conforme os itens saíam dela, a página inteira (inclusive a mala) mudava de posição na
tela a cada peça colocada — no jogo de verdade, isso faria o tabuleiro "pular" debaixo do dedo
do jogador a cada acerto. Corrigido dando altura fixa à bandeja, independente de quantos itens
restam nela.

## Estrutura de arquivos

```
index.html              shell da página
styles.css                visual, cores das peças, layout da mala e da bandeja
src/
  jogoReducer.ts           lógica pura do puzzle (testável sem navegador)
  jogoReducer.test.ts       suíte de testes
  main.ts                   DOM, input (arrasto/tap), renderização
```

## Deploy

Site estático puro (HTML/CSS/JS compilado): builda com `npx tsc` e sobe o resultado
(`index.html`, `styles.css`, `dist/`) em qualquer hospedagem estática.

## O que é MVP de propósito

- **8 itens fixos**: mesma decisão do `cartas-da-masmorra` — escopo fechado de propósito, pra
  ficar 100% polido em vez de grande e raso.
- **Sem níveis progressivos**: um jogo maior teria malas de tamanhos diferentes ou mais itens
  por fase. Aqui é uma única mala, pensada como peça de portfólio.
- **Sem som**: fora do escopo deste MVP, pelo mesmo motivo do `cartas-da-masmorra`.
