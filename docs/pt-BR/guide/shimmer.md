# Shimmer

**Suporte Web desde a RC.10:** estes efeitos também estão disponíveis nos métodos do runtime e dos escopos de [`/web`](./web-effects). Estas APIs estão incluídas na RC.10.

Passe uma faixa de luz pelo placeholder enquanto o conteúdo carrega:

<Clip name="shimmer" caption="Shimmer sobre placeholders de carregamento." />

```ts
import { shimmer } from '@rafaelaugusto/jolt'

const stopShimmer = shimmer(placeholder)
// Quando o conteúdo estiver pronto:
stopShimmer()
```

Recebe uma view ou um ref que contenha uma. Aplique em um container para passar a faixa por todas as formas do skeleton juntas. A máscara varia a opacidade, então as cores das formas e do fundo determinam o contraste; formas claras em um fundo escuro produzem uma faixa luminosa.

## Tempo

```ts
const stopShimmer = shimmer(placeholder, { duration: 2000 })
```

`duration` é o tempo em milissegundos de cada passagem, incluindo a entrada e a saída da faixa. O padrão é `1500`. Precisa ser um número positivo e finito.

No iOS, uma máscara `CAGradientLayer` anima suas `locations` pelo Core Animation. No Android, um drawable no overlay da view aplica a mesma máscara com um `LinearGradient` movido por um `ValueAnimator`. Nas duas plataformas a repetição é nativa, sem callback JavaScript por frame. Mudanças de layout redimensionam a máscara sem reiniciar a passagem.

## Limpeza

A função retornada remove o shimmer e seus listeners. Pode chamá-la mais de uma vez. Iniciar outro shimmer na mesma view substitui o anterior; a função de limpeza antiga não para o efeito novo.

Chamadas feitas antes do carregamento esperam pela view e por um layout com tamanho maior que zero. Descarregar a view remove a máscara nativa e o observer de acessibilidade; carregá-la novamente inicia outra passagem. Isso também cobre a ida para segundo plano e a volta ao app. Chame a função retornada para encerrar o shimmer de vez, inclusive enquanto a view estiver descarregada.

```vue
<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'nativescript-vue'
import { shimmer } from '@rafaelaugusto/jolt'

const placeholder = ref()
let stop: (() => void) | undefined

onMounted(() => {
  stop = shimmer(placeholder.value)
})
onUnmounted(() => stop?.())
</script>

<template>
  <StackLayout ref="placeholder" />
</template>
```

Máscaras existentes, incluindo clip paths do NativeScript, continuam no lugar. A limpeza remove só o gradiente do Jolt. Shimmer não muda a opacidade, o transform, a interação ou as propriedades de acessibilidade da view. Use `stopShimmer()` para pará-lo; `stop(view)` controla as animações do `animate()`.

## Pausar e retomar {#pause-and-resume}

A função de limpeza retornada também é um handle, então a varredura pode esperar enquanto a tela está em cache ou coberta:

```ts
const placeholder = shimmer(card)
placeholder.pause()
placeholder.play()
placeholder()
```

<Clip name="effect-handles-ios" caption="Simulador do iPhone 17 Pro, iOS 26.2: Pause segura o shimmer, o loader, a entrada do texto e o número rolando no mesmo quadro; Play continua de onde pararam." />

<Clip name="effect-handles-android" caption="Emulador Android 16 (API 36): Pause segura o shimmer, o loader, a entrada do texto e o número rolando no mesmo quadro; Play continua de onde pararam. Toques reais via ADB, velocidade original; não é evidência de aparelho físico." />

`pause()` segura a varredura no frame atual e `play()` continua dali. `suspend()` e `resume()` são a mesma retenção para um dono, como uma tela em cache; a varredura só roda quando nenhum dos dois a segura. `paused`, `suspended` e `disposed` informam o estado, e `cancel()` e `dispose()` fazem o mesmo que chamar o handle. Uma retenção pedida antes de a view carregar vale quando a varredura começa e sobrevive a descarregar e recarregar.

`scope.add(shimmer(view))` deixa um escopo de movimento pausar a varredura durante a suspensão e removê-la no descarte. O iOS congela o relógio da máscara e o Android pausa o animator.

## Compatibilidade

**Código posterior à RC.18.4, ainda não publicado.** O Android desenha a mesma passagem, com a mesma opção e o mesmo padrão, depois que o app é recompilado com o código nativo desta versão. Sem esse código, `shimmer()` retorna um handle inerte que já está `disposed`.

<Clip name="shimmer-android" caption="Emulador Android 16 (API 36): a faixa percorre o card de esqueleto, acompanha um redimensionamento, Stop devolve o card ao normal e Start recomeça a passagem. Toques reais via ADB, velocidade original; não é evidência de aparelho físico." />

A faixa é desenhada no overlay da view, então a view mantém o drawable de fundo, o foreground, as bordas, o recorte e qualquer `RenderEffect`. Nada é substituído; um `RenderEffect` de desfoque também suaviza a faixa, porque vale para tudo o que a view desenha. A máscara precisa do conteúdo da view numa camada offscreen: uma view sem tipo de camada recebe uma camada de hardware enquanto a passagem roda, e a limpeza, o unload ou o Reduzir Movimento a devolvem ao estado anterior. Uma view que já tem camada de hardware ou de software a mantém.

O animator para enquanto a view não é desenhada: oculta, desanexada ou numa activity parada. O unload, que o NativeScript também faz quando o app vai para o background, remove o overlay, e o load começa uma nova passagem. Uma escala de duração de animação igual a zero (Remover animações) conta como Reduzir Movimento, inclusive quando é ativada durante a passagem.

Com Reduzir Movimento ativado, o placeholder fica estático na opacidade normal. Mudar essa preferência durante o shimmer remove ou retoma a faixa automaticamente.
