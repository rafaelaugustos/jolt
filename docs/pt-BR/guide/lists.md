# Linhas de lista

Disponível na **0.1.0-rc.16**. Consulte [contratos de movimento](./motion-contracts) para gestos/velocidade e adições SwiftUI, e [coleções e scroll](./collections-scroll) para transferência contínua, CollectionView e reordenação horizontal/RTL.

RC.15 (Beta): veja [valores combinados, scroll nativo, saídas e listas por chave](./values-scroll-lists) para as adições e os limites por plataforma.

Toque uma entrada em cada linha de uma `ListView` conforme ela aparece no scroll:

<Clip name="lists-android" caption="Linhas aparecendo com fade enquanto a lista rola, no Android." />

```ts
import { animateItems } from '@rafaelaugusto/jolt'

const unlink = animateItems(listView, 'fadeInUp')
```

Toda linha que a lista entrega toca a animação, com os mesmos keyframes, presets e transições de [`animate()`](./animating). Uma linha que ainda não está na tela recebe o primeiro keyframe na hora e toca quando a lista faz o layout dela, então nada aparece com opacidade cheia antes.

```ts
animateItems(listView, { opacity: [0, 1], x: [-16, 0] }, { duration: 250 })
animateItems(listView, 'popIn', 'bouncy')
```

Cada linha anima sozinha quando aparece, então `stagger` não tem o que espaçar e é rejeitado.

## Linhas recicladas

Listas reutilizam um punhado de views de linha enquanto você rola. Quando uma linha é reaproveitada para outro item, o Jolt para o que ela ainda estava tocando e recomeça a entrada do primeiro keyframe. As outras animações da linha, iniciadas pelo seu código, ficam como estão.

Com `once`, cada item de dados anima só na primeira vez em que aparece. Uma linha reaproveitada para um item que já foi mostrado assenta nos valores finais:

```ts
animateItems(listView, 'fadeInUp', { once: true })
```

Os itens são acompanhados por identidade: um objeto conta como o mesmo item enquanto você mantém a mesma referência, e um item primitivo é lembrado pelo índice. Trocar os itens por objetos novos anima tudo de novo.

## Quais listas

O alvo é a `ListView` do core, ou qualquer coisa que notifique `itemLoading` com o `index` e a `view` da linha e liste as linhas realizadas por `eachChildView`, que é o contrato da CollectionView da comunidade também. Listas com seções informam a seção junto com o índice. Alvos embrulhados, como um template ref do NativeScript-Vue, funcionam do mesmo jeito que em `animate()`.

## Limpeza

O retorno é uma função de limpeza idempotente:

```ts
unlink() // para de escutar e assenta cada linha nos valores finais
```

Descarregar a lista também remove o efeito, então uma página em cache precisa de uma nova chamada quando volta. As linhas param nos valores que estão mostrando e vão para os valores finais que a animação alcançaria, para nenhuma linha ficar meio apagada. Valores finais que dependem da view, como keyframes `null`, animações relativas e caminhos, ficam onde pararam.

[Receitas nativas completas](recipes.md)

Cada linha também libera sua animação de entrada ao descarregar e estabiliza as propriedades que ela possui. O vínculo não retém células fora da tela até a lista inteira descarregar.

## Views entrando em um ScrollView {#viewport-enter}

Cards, seções e itens de uma linha do tempo dentro de um `ScrollView` comum não são linhas de lista. `viewportEnter()` toca uma entrada quando cada um deles aparece na rolagem:

```ts
import { viewportEnter } from '@rafaelaugusto/jolt'

const entrance = viewportEnter(cards, 'fadeInUp', {
  amount: 0.3,
  transition: { type: 'spring', duration: 620, stagger: 70 },
})
```

<Clip name="viewport-enter-ios" caption="Simulador do iPhone 17 Pro, iOS 26.2: os cards entram enquanto a demo rola o ScrollView por código e repetem a entrada na volta com once: false. Sem dedo." />

<Clip name="viewport-enter-android" caption="Emulador Android 16 (API 36): os mesmos cards entrando com swipes reais via ADB e repetindo a entrada na volta com once: false. Velocidade original." />

Os alvos são views ou refs. A animação é um conjunto de keyframes ou um preset, `fadeInUp` quando omitida.

`stagger` espaça os alvos que entram na mesma passada, pela ordem deles na lista passada. Um alvo que entra sozinho começa na hora, por mais abaixo que esteja na lista, e `from` conta dentro da passada. Os alvos já visíveis quando a entrada começa formam a primeira passada e se escalonam entre si. Desde a 0.1.0-rc.20, o `viewportEnter()` da Web segue a mesma regra, e cada callback do `IntersectionObserver` é uma passada.

<Clip name="web-viewport-arrival-chromium" caption="Chromium 156 no macOS arm64, rolagem real com a roda do mouse no lab Web de ciclo de vida: os dois cards visíveis no início se escalonam, cards que entram sozinhos começam na hora e três blocos que chegam juntos se seguem a cada 160 ms. Velocidade original; entrada por roda do mouse, não por toque." />

| Opção        | Padrão                                | Significado                                                                                                  |
| ------------ | ------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `root`       | o `ScrollView` ancestral mais próximo | o ancestral rolável a observar                                                                               |
| `once`       | `true`                                | toca só na primeira vez; `false` repete depois que o alvo sai por completo e volta                           |
| `amount`     | `'some'`                              | fração do alvo que precisa estar dentro: de 0 a 1, `'some'` ou `'all'`                                       |
| `margin`     | `0`                                   | DIPs somados à caixa do root, como um número ou `{ top, right, bottom, left }`; valores negativos a encolhem |
| `transition` | nenhum                                | as opções ou o nome de spring que `animate()` aceita                                                         |
| `disabled`   | `false`                               | começa sem observar                                                                                          |

Os dois eixos contam, então um `ScrollView` horizontal funciona do mesmo jeito. Um alvo maior que o root é medido em relação à área do root.

A visibilidade vem dos eventos de scroll do root e das mudanças de layout do alvo e de seus ancestrais. As posições são medidas uma vez após uma mudança de layout e, dali em diante, comparadas com o offset da rolagem; não há timer nem trabalho por frame enquanto nada se move. Um alvo que sai no meio da entrada assenta nos valores finais.

Descarregar um alvo libera seus listeners, e carregá-lo de novo volta a observá-lo. Chame `refresh()` depois de mover um alvo para outro pai, ou depois que uma transformação mudou a posição dele sem layout. O handle também informa e controla o observador:

```ts
entrance.pending
entrance.completed
entrance.update({ disabled: true })
entrance.refresh()
entrance.dispose()
```

`pending` conta as entradas tocando agora e `completed` os alvos que terminaram a sua. Desativar assenta o que está tocando e conta os alvos visíveis como já entrados.

Com movimento reduzido, as transformações saltam para os valores finais, então nada se desloca; a opacidade mantém o tempo, como em `animate()`.

Um escopo de movimento é dono dela como dos outros helpers. A suspensão para de observar e assenta o que está tocando, a retomada mede de novo, e descartar o escopo descarta a entrada:

```ts
const scope = motionScope()
scope.viewportEnter(cards, 'fadeInUp', { once: false })
```

Linhas recicladas de `ListView` continuam com `animateItems()`. As unidades são DIPs; o `viewportEnter()` da Web recebe margens CSS e observa elementos com `IntersectionObserver`.
