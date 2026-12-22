# SwiftUI: solturas, física e gestos

**Não está na 0.1.0 (Beta).** Estas APIs saem na próxima versão do `JoltSwiftUI`, para iOS 17+ e macOS 14+. Elas levam ao SwiftUI o que [drag](./drag), [gravidade](./gravity), [física de círculos](./circle-physics), [grafos de interação](./interaction-graphs), [reordenação](./reorder) e [presets](./presets) já fazem no NativeScript e na Web. Veja [instalação](./swiftui) e [propriedade dos recursos](./swiftui-motion).

## Soltura do arraste {#drag}

`JoltDragModel` usa a velocidade da soltura. Com `.snap`, a view vai com uma mola até a parada mais próxima de onde ela chegaria por inércia, então um arremesso curto pode passar por várias paradas. Sem paradas, a view fica onde você a deixou.

```swift
@StateObject private var drag = try! JoltDragModel(
    bounds: .init(x: 0...240, y: 0...0),
    snaps: [0, 80, 160, 240].map { CGPoint(x: $0, y: 0) },
    axis: .x, rubberband: true)

Card().joltDrag(drag)
```

- `axis: .x` ou `.y` trava a outra direção.
- `rubberband: true` deixa a view passar do limite com resistência crescente e voltar com uma mola. Sem ele, o limite é rígido: a view nunca passa dele, nem enquanto a mola se acomoda.
- `release: .inertia(friction: 0.998)` desliza até parar dentro dos limites, ou até uma parada, se o modelo tiver alguma.
- Um dedo ou mouse parado por mais de 80 ms antes de soltar não arremessa nada.
- x cresce a partir da borda inicial. Em layouts da direita para a esquerda, a view agora segue o dedo; antes, ia para o lado contrário.

Com Reduzir Movimento, a view vai direto ao destino.

## Gravidade e atraso {#gravity}

```swift
Ball().joltMotion(
    to: dropped ? try! JoltPose(y: 120) : .identity,
    transition: try! .gravity(acceleration: 1800, restitution: 0.55).delay(90))
```

`.gravity` cai até o destino em pontos por segundo ao quadrado e quica nele sem ultrapassá-lo. `restitution` é a parte da velocidade que cada quique mantém, de 0 até menos de 1; um valor que exigiria mais de 512 quiques ou 60 segundos é rejeitado quando o movimento começa. Em `joltMotion`, uma pose cai em linha reta ao longo da mudança, e o SwiftUI mistura uma interrupção. Já um `JoltMotionValue` repassa a velocidade.

`.delay(_:)` funciona com todas as transições, e `JoltPresetParameters(delay:)`, com todos os presets. Uma animação repetida espera só antes da primeira passagem.

`JoltTransition.Kind` tem dois casos novos, `gravity` e `segments`. Inclua-os se o seu código faz um switch com todos os casos.

## popOut e presets de atenção {#attention}

`JoltPreset.popOut` cresce um pouco antes de sair, como a receita compartilhada. Nove presets de atenção tocam sobre a pose da própria view e voltam a ela: `pulse`, `bounce`, `shake`, `wiggle`, `heartbeat`, `jelly`, `flash`, `tada` e `spin`.

```swift
Bell().joltAttention(.shake, trigger: unread)
Dot().joltAttention(.pulse, while: recording)
```

`milliseconds:` estica a receita inteira. Para controlar a partir de um modelo, guarde um `JoltAttentionPlayer` com `play`, `finish`, `cancel` e `pause`. Reduzir Movimento pula os presets que movem a view e mantém o `flash`.

<Clip name="swiftui-release-ios" caption="Simulador iPhone 17 Pro / iOS 27.0, toques reais do XCTest: uma soltura lenta fica na parada próxima, um arremesso chega à última, a borda elástica volta, quatro bolas caem com atrasos escalonados, cartões saem com popOut e cinco presets de atenção tocam. Não é gravação em aparelho físico." />

## Física de círculos {#physics}

`JoltPhysicsWorld` executa o mesmo kernel C do plugin iOS do NativeScript: círculos que caem, colidem, ficam presos por molas e param em pontos de encaixe. `JoltPhysicsBoard` os desenha com as suas views.

```swift
@StateObject private var world = try! JoltPhysicsWorld(
    size: CGSize(width: 340, height: 440),
    bodies: [
        .init("swing", radius: 30, x: 80, y: 120,
              attachment: .init(anchor: CGPoint(x: 110, y: 0), length: 110, line: .init())),
        .init("ball", radius: 40, x: 170, y: 220, mass: 2),
    ])

JoltPhysicsBoard(world) { id in Circle().fill(id == "ball" ? .indigo : .cyan) }
    .frame(width: 340, height: 440)
```

As posições são centros em pontos, com x para a direita em todos os idiomas. Um quadro de outro tamanho ajusta posições, âncoras e pontos de encaixe; raios e comprimentos de mola não mudam. A view de um corpo é construída uma vez, não a cada quadro.

|                    | Limite                                                          |
| ------------------ | --------------------------------------------------------------- |
| Corpos             | 1–16, raio 12–256 pt, massa 0,1–100, sem sobreposição no início |
| Velocidade         | 1.200 pt/s, também enquanto um dedo segura o corpo              |
| Molas entre corpos | 32, no máximo 4 por corpo                                       |
| Pontos de encaixe  | 1–8 por corpo; não combinam com âncora nem com ligação          |

`impulse`, `attach`, `link`, `unlink`, `snap(_:to:)`, `reset`, `cancel`, `pause`, `play` e `snapshot()` controlam o mundo. O relógio para quando todos os corpos estão em repouso. `status` informa `running`, `sleeping`, `paused`, `invalidBounds` ou `disposed`. Uma travada maior que 100 ms é descartada, não compensada. Reduzir Movimento pausa o mundo; use `reducedMotion: .ignore` só quando o movimento é o próprio conteúdo.

Um corpo não tem ação de acessibilidade própria. Ofereça botões que chamem `snap(_:to:)` ou `impulse` para tudo o que a pessoa precisa fazer.

<Clip name="swiftui-physics-ios" caption="Simulador iPhone 17 Pro / iOS 27.0, toques reais do XCTest: um círculo é arremessado, outro para em um ponto de encaixe, uma mola puxa o terceiro até o dedo, depois impulso, pausa e reinício. Não é gravação em aparelho físico." />

## Pinça, rotação e alvos do app nos grafos {#graphs}

`JoltInteractionGraph` agora recebe entradas `pinch` e `rotate`, valores de drag com `start: 'pointer'` e alvos vindos do seu código. Os documentos são os mesmos que as [outras plataformas](./interaction-graphs#inputs) executam.

```swift
try graph.move("scale", to: 1)                  // with the value's own spring
try graph.move("split", to: 160, animated: false)
let speed = try graph.velocity("x")
```

`move` mantém o valor dentro dos limites, ignora os pontos de encaixe e lança um erro se o nome não for de um valor de drag. Pinça e rotação usam `MagnifyGesture` e `RotateGesture` do SwiftUI, então o limiar de início é o da Apple. Entradas `scroll` continuam rejeitadas.

<Clip name="swiftui-graph-gestures-ios" caption="Simulador iPhone 17 Pro / iOS 27.0, toques reais do XCTest: dois dedos ampliam a foto para 2× e a giram até 90°, um dedo a move, o app a restaura; depois um toque posiciona o divisor, um arraste o move e o app o centraliza. Não é gravação em aparelho físico." />

## Reordenação horizontal e em grade {#reorder}

`JoltReorderCollection` arrasta itens inteiros: depois de 350 ms pressionando no iOS, na hora com o mouse no macOS. O `layout` do modelo os posiciona.

```swift
@StateObject private var photos = try! JoltReorderModel(
    ids, rowHeight: 84, spacing: 10, layout: .grid(columns: 3)) { move in
        save(move.key, before: move.beforeKey)
    }

JoltReorderCollection(photos) { id in Photo(id) }
```

- `.horizontal`: `rowHeight` é a largura do item. `measuresRows: true` mede cada largura.
- `.grid(columns:)`: células iguais que dividem a largura; `rowHeight` é a altura delas.
- Segurar um item perto da borda rola a lista. A ordem horizontal e as colunas da grade seguem a direção do layout.
- O VoiceOver recebe "Move back" e "Move forward", que você pode [traduzir](./accessibility-text#swiftui). No macOS, as setas movem o item em foco.
- Com Reduzir Movimento, a reordenação acontece sem animação.

`JoltReorderList` e `JoltLazyReorderList` não mudam.

<Clip name="swiftui-reorder-ios" caption="Simulador iPhone 17 Pro / iOS 27.0, toques reais do XCTest: um item anda duas posições na lista horizontal, outro rola até o fim pela borda, depois duas células da grade mudam de lugar, uma delas com a grade rolando. Não é gravação em aparelho físico." />

## Taxa de quadros {#frame-rate}

`JoltClock` pede a taxa máxima da tela, até 120 Hz. Um iPhone com ProMotion também precisa desta chave no Info.plist do app; sem ela, o iOS mantém o relógio em 60 Hz. O Xcode não a adiciona por uma configuração de build, então coloque-a em um arquivo Info.plist.

```xml
<key>CADisableMinimumFrameDurationOnPhone</key>
<true/>
```

`try JoltClock.shared.setFrameRate(.upTo(60))` define um limite menor, de 10 a 240, para economizar energia. Em um Mac com tela de 120 Hz, o relógio mediu 120 atualizações por segundo antes e depois desta mudança, e 29,7 com `.upTo(30)`. O ProMotion em um iPhone não foi medido.

## Evidências e limites {#limits}

Fixtures geradas comparam gravidade, solturas de arraste, atrasos, popOut, presets de atenção e sessões completas de física com os cálculos TypeScript compartilhados. Testes de interface conduzem os quatro labs com toques reais no simulador iOS, também em um layout da direita para a esquerda. As gravações são do simulador iOS; mostram o comportamento, não o desempenho em aparelhos.
