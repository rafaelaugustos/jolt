# Indicadores de carregamento

**Suporte Web desde a RC.10:** estes efeitos também estão disponíveis nos métodos do runtime e dos escopos de [`/web`](./web-effects). Estas APIs estão incluídas na RC.10.

Adicione um indicador de carregamento a uma view vazia:

<Clip name="loaders" caption="Pontos, barras e um anel." />

```ts
import { loader } from '@rafaelaugusto/jolt'

const stopLoading = loader(slot, {
  style: 'dots',
  color: '#71717a',
  size: 48,
  duration: 1200,
})

stopLoading() // quando o conteúdo estiver pronto
```

O indicador fica centralizado no alvo. Um `CAReplicatorLayer` repete uma única camada animada: três bolinhas pulsando, cinco barras de equalizador ou doze bolinhas com variação de opacidade ao redor de um anel. O Core Animation executa o loop sem callbacks JavaScript por frame nem views extras do NativeScript. No Android, um drawable no overlay usa a mesma geometria sem views extras nem callbacks JavaScript por frame.

## Opções

| Opção      | Padrão      | Significado                                                               |
| ---------- | ----------- | ------------------------------------------------------------------------- |
| `style`    | `'dots'`    | `'dots'`, `'bars'` ou `'ring'`.                                           |
| `color`    | `'#71717a'` | Uma string de cor do NativeScript.                                        |
| `size`     | `48`        | Largura e altura máximas em DIPs. Diminui para caber nos limites do alvo. |
| `duration` | `1200`      | Milissegundos por ciclo.                                                  |

Tamanho e duração precisam ser números finitos positivos. Opções inválidas lançam um erro antes de substituir um loader existente. O indicador acompanha mudanças de layout sem reiniciar a animação.

O alvo precisa ter largura e altura maiores que zero; o loader não define seu tamanho intrínseco. Ele adiciona uma camada sem alterar conteúdo, máscaras, transformações ou áreas de toque existentes. Um `GridLayout` vazio serve como espaço para o indicador. O recorte existente continua valendo.

```vue
<GridLayout
  ref="slot"
  width="80"
  height="64"
  accessibilityLabel="Carregando resultados"
/>
```

Defina um rótulo acessível ou mostre um status de carregamento próximo ao indicador. Camadas decorativas não criam elementos de acessibilidade, e o Jolt preserva as configurações de acessibilidade do alvo.

## Limpeza e ciclo de vida

`loader()` aceita uma view ou uma ref que contenha uma e retorna uma função de limpeza idempotente. Iniciar outro loader no mesmo alvo substitui o anterior. Uma função de limpeza antiga não remove o substituto. Use a função retornada para parar o loader; `stop(view)` controla as animações de `animate()`.

Chamadas feitas antes do carregamento esperam uma janela e um layout com tamanho maior que zero. O evento `unloaded`, inclusive ao colocar o app em segundo plano, remove as camadas nativas e o observador de Reduzir Movimento. O evento `loaded` recria o indicador. Um alvo com tamanho zero remove o efeito temporariamente, até que exista um layout utilizável.

A limpeza explícita também remove os listeners e impede qualquer reinício. Guarde a função e chame quando o componente responsável for desmontado.

## Pausar e retomar {#pause-and-resume}

A função de limpeza retornada também é um handle:

```ts
const busy = loader(indicator, { style: 'dots' })
busy.pause()
busy.play()
busy()
```

`pause()` segura o indicador no frame atual e `play()` continua sem reiniciar o ciclo. `suspend()` e `resume()` são a mesma retenção para um dono, como uma tela em cache, e o indicador só roda quando nenhum dos dois o segura. `paused`, `suspended` e `disposed` informam o estado. Uma retenção pedida antes de o alvo carregar vale quando o indicador é criado.

Adote-o com `scope.add(loader(view))` para pausá-lo durante a suspensão do escopo e removê-lo no descarte. O iOS congela o relógio do replicador. O Android mantém a pose com um animador que permite ajustar a posição do ciclo.

## Reduzir Movimento e plataformas

Com Reduzir Movimento ativado, as bolinhas, barras ou o anel continuam visíveis, sem animação. O loader acompanha mudanças nessa preferência enquanto está carregado e retoma a animação se ela for desativada.

**Desde a 0.1.0-rc.19.** O Android desenha bolinhas, barras e o anel com as mesmas opções e os mesmos padrões depois que o app é recompilado com o código nativo desta versão; sem esse código, `loader()` retorna um handle inerte que já está `disposed`. O indicador é desenhado no overlay do alvo, acima dos filhos, e o alvo mantém o drawable de fundo, o foreground, o tipo de camada e qualquer `RenderEffect`. O animator para enquanto o alvo não é desenhado: oculto, desanexado ou numa activity parada. Uma escala de duração de animação igual a zero (Remover animações) conta como Reduzir Movimento, inclusive quando é ativada com o loader rodando.

<Clip name="loaders-android" caption="Emulador Android 16 (API 36): bolinhas, barras e anel nas cores pedidas, ajustados a espaços de 28 DIPs e de volta, depois parados e iniciados de novo. Toques reais via ADB, velocidade original; não é evidência de aparelho físico." />

## Quando o JavaScript está ocupado {#busy-thread}

Depois de recompilar o app, views Android com aceleração de hardware na API 25 ou superior usam `AnimatedVectorDrawable` no ciclo padrão de 1.200 ms. A cor e o tamanho acompanham as opções. Outras durações, API 24, renderização por software e recursos ausentes usam `ValueAnimator` na thread de interface. Só o ciclo vetorial em execução é independente. Iniciar, parar e pausar dependem da thread de interface. Como o Android não permite ajustar a posição do vetor, ao pausar ou ocultar o alvo o animador de interface assume a fase estimada. Ao retomar, a animação volta ao vetor no início do próximo ciclo.

Em seis bloqueios de 300 ms no emulador Android 16, os três indicadores vetoriais mudaram em todas as janelas medidas. Os controles de 1.201 ms ficaram parados. Na Web, os indicadores existentes também mudaram nas seis janelas em cada navegador testado (Chromium, Firefox e WebKit), enquanto o controle com callback JavaScript por frame ficou parado. O teste mostra avanço visível. A fluidez no aparelho físico ainda precisa de medição.

<Clip name="loader-busy-emulator" caption="Emulador Android 16, build de produção. A marca amarela antecede cada bloqueio de 300 ms. Compare a linha superior com os controles da thread de interface abaixo. A validação em aparelho físico segue pendente." />
