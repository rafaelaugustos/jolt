# Bottom sheet

`bottomSheet()` combina arraste nativo, transferência para o scroll, springs, backdrop e acompanhamento do teclado em uma receita opcional dentro da página. Importe de `@rafaelaugusto/jolt/bottom-sheet`; o entry point principal continua independente do sheet.

Disponível desde a **0.1.0-beta.17**, no pacote principal. Depois de [instalar ou atualizar](./install), recompile o app para incluir os callbacks nativos de contato. Não exige o plugin opcional de propriedades nativas.

Coloque um `GestureSurface` diretamente em um `GridLayout` de uma célula que ocupe a área do overlay. Dentro do painel, use um handle separado e um `ScrollView` vertical do NativeScript. O backdrop é um irmão atrás do painel. As views e sua aparência continuam pertencendo ao app.

```ts
import { bottomSheet } from '@rafaelaugusto/jolt/bottom-sheet'
import { motionScope } from '@rafaelaugusto/jolt'

const scope = motionScope()
const sheet = scope.add(
  bottomSheet(panel, {
    handle,
    scrollView: results,
    snap: ['content', '50%', '90%'],
    backdrop,
    returnFocus: openButton,
    keyboard: 'follow',
  }),
)

sheet.open('50%')
sheet.expand() // Próxima parada de maior altura
sheet.collapse() // Próxima parada menor, depois fecha
sheet.dismiss()
// Ao destruir o componente:
scope.dispose()
```

O handle é uma view acessível separada: suas ações não transformam todos os filhos do painel em um único elemento do leitor de tela. `GestureSurface` também é exportado pelo entry point do bottom sheet.

## Arraste, scroll e paradas que mudam

Os snaps são alturas positivas em DIP, percentuais até `100%` ou `content`. Os percentuais usam a altura útil do host, descontando safe areas e a sobreposição do teclado. `content` mede `scrollView.content` e a área do painel fora do scroll. Sem ScrollView, passe uma view `content` com tamanho intrínseco contendo o conteúdo desejado do sheet.

Mudanças de layout recalculam as paradas. Conteúdo que cresce, redimensionamento do host e rotação atualizam o alvo lógico sem reiniciar o spring nativo em outra posição. O viewport usa a maior parada, permitindo alcançar as últimas linhas quando totalmente expandido. Também existe `sheet.remeasure()` para mudanças controladas pelo app.

Arrastar para cima dentro da lista primeiro expande o painel e depois rola o conteúdo, no mesmo contato. Arrastar para baixo primeiro retorna a lista ao topo e depois move o painel. Tocar interrompe um fling imediatamente; soltar sem chegar a arrastar também escolhe uma parada. O coordenador nativo cuida do movimento e do consumo do scroll. Painel e backdrop usam bindings nativos de motion values. JavaScript trata eventos de layout/teclado e observa brevemente o fechamento para esconder as views após o repouso.

<Clip name="bottom-sheet-ios" caption="Entrada real via XCTest em simulador iOS 26: conteúdo que cresce, transferência do arraste para o scroll, campo focado acompanhando o teclado virtual e fechamento. Não é uma medição em aparelho físico nem de desempenho do leitor de tela." />

<Clip name="bottom-sheet-android" caption="Entrada real do sistema em emulador Android: expansão antes de rolar, retorno da lista ao topo antes de mover o painel, conteúdo que cresce, acompanhamento do teclado e fechamento pelo botão voltar." />

## Fechar a partir da menor altura {#drag-dismiss}

Com `snap: ['90%', '35%']` e `dragDismiss: 'lowest'`, um puxão rápido a partir de 90% pode recolher o painel até 35%. Só um novo arrasto iniciado nessa altura pode fechá-lo. O padrão `'any'` permite fechar a partir de qualquer parada.

Ao iniciar o contato, o Jolt compara a parada selecionada com a menor altura medida. Uma altura em DIPs, uma porcentagem e `'content'` podem trocar de ordem após um redimensionamento. Em caso de empate, todas as paradas de menor altura permitem o fechamento. Uma nova medição atualiza os destinos e a permissão é recalculada no próximo contato. Ao recolher o painel, o Jolt informa a nova parada com causa `'drag'` sem solicitar o fechamento.

A opção preserva o botão Voltar, o toque no fundo, as ações de acessibilidade e as chamadas explícitas. Com `dismissible: false`, o usuário pode mudar de parada, mas não pode fechar o painel. Movimento reduzido, interrupção, pausa e descarte seguem o ciclo de vida normal. [Na Web](./web-native-scrolling#sheet), as alturas usam pixels CSS em vez de DIPs.

<Clip name="sheet-lowest-ios" caption="Simulador do iOS 27 com XCTest. O primeiro arrasto recolhe o painel e o segundo o fecha. Depois de reabrir, o botão Close funciona em 90%." />

<Clip name="sheet-lowest-android" caption="Emulador do Android 16 com toque automatizado. Dois arrastos recolhem e fecham o painel. Em seguida, Voltar fecha o painel a partir de 90%." />

## Teclado e fechamento

`keyboard: 'follow'` é o padrão. Com o teclado visível, o sheet ocupa temporariamente a área útil acima dele, mantém o campo focado visível e guarda o snap escolhido. Quando o teclado desaparece, o snap é restaurado. Se o Android já redimensionou o host, o espaço do teclado não é descontado novamente. Use `'none'` quando o app já cuida disso.

O backdrop, uma soltura para baixo, o voltar do Android e a ação nativa de acessibilidade podem fechar o sheet. `dismissible: false` desativa essas formas de fechamento pelo usuário; `sheet.dismiss()` continua funcionando. Um fechamento interrompido não chama `onDismiss` nem restaura o foco antes da hora.

Desde a **0.1.0-rc.4**, os insets de safe area vêm do host, em DIP. O Core já posiciona os filhos do host dentro desses insets, então o painel começa no inset superior do host e a altura útil desconta os dois insets. Sob um indicador de home, o painel se estende até a borda da janela enquanto o conteúdo fica acima do indicador; enquanto o teclado cobre essa borda, o painel termina no teclado. `safeArea: { top, bottom }` substitui os insets medidos quando o layout externo já cuida deles; um override de topo só soma ao posicionamento do host. Mantenha o host do overlay na mesma janela do painel e do teclado.

<Clip name="bottom-sheet-safe-area-ios" caption="Entrada real via XCTest num simulador de iPhone 17 Pro (iOS 26.0) com host de janela inteira: o snap de conteúdo termina na borda da janela com as linhas acima do indicador de home, o snap total começa abaixo da barra de status e o painel acompanha o teclado. Gravação de simulador, não evidência de aparelho físico." />

## Voltar preditivo do Android {#android-predictive-back}

**Desde a 0.1.0-rc.19.** No Android 14 (API 34) ou superior, um sheet que pode ser fechado acompanha o gesto de voltar do sistema antes da confirmação. O app precisa ativar o voltar preditivo no manifest e ser recompilado com o código nativo desta versão:

```xml
<application android:enableOnBackInvokedCallback="true">
```

A prévia vem ligada por padrão onde o manifest optar por ela: `predictiveBack` não precisa de valor, e `false` mantém o voltar como um fechamento único.

```ts
const sheet = bottomSheet(panel, {
  backdrop,
  predictiveBack: { distance: 72 }, // DIPs. O padrão, `true`, usa 56.
})
```

<Clip name="bottom-sheet-predictive-back-android" caption="Emulador Android 16 (API 36): o gesto de voltar desloca o sheet em direção ao fechamento e o fundo acompanha; cancelar devolve o painel ao ponto de 50% e um segundo gesto confirma. Gestos de sistema injetados, velocidade original." />

O progresso do gesto move o painel em direção à posição fechada por no máximo `distance`, sem passar do percurso que resta até fechar. O backdrop esmaece na mesma proporção desse percurso. Cada evento de voltar é aplicado nativamente, sem uma chamada JavaScript por amostra. Cancelar o gesto devolve o painel ao snap em que ele estava, com a mola do sheet. Confirmar continua o fechamento normal a partir da posição da prévia: `onChange(null)` e depois um único `onDismiss()` quando o painel assenta, ambos com a causa `'back'`. `onBack` ainda pode [recusar o voltar](#change-cause).

O voltar fecha o sheet de uma vez, como antes, quando não há o que antecipar:

- abaixo da API 34, sem a opção no manifest ou sem o código nativo desta versão;
- com Reduzir Movimento, incluindo escala de duração de animação igual a zero;
- quando o sistema não informa progresso, como ao pressionar a tecla de voltar;
- quando o gesto começa com o painel sendo arrastado ou ainda assentando;
- com `predictiveBack: false`.

`dismissible: false` não instala callback de voltar: não há prévia, o sheet não é fechado e o voltar é tratado pela página, como antes. Com o teclado visível, o callback fica desativado, então o primeiro voltar fecha o teclado. Um sheet pausado também não mostra prévia.

Na API 34 ou superior, o sheet aberto responde ao voltar pelo `OnBackPressedDispatcher` da activity, à frente dos callbacks registrados antes de ele abrir. Um voltar fecha apenas o sheet aberto mais recentemente. Um voltar que mostrou prévia é confirmado pelo próprio sheet, e os listeners de `activityBackPressedEvent` não são notificados nesse caso. Um voltar sem prévia é repassado ao handler anterior, então esses listeners rodam como antes.

O [`bottomSheet`](./web-platforms#sheet) da Web não tem equivalente. Os navegadores informam uma navegação de volta depois que ela aconteceu e não expõem à página o progresso do gesto do sistema. [`predictiveBack()`](./predictive-back) continua sendo a API para superfícies que pertencem ao app.

## Causas e recusa do voltar {#change-cause}

**Desde a 0.1.0-rc.20.** `onChange(point, cause)` e `onDismiss(cause)` recebem o que moveu ou fechou o sheet, para distinguir um voltar com prévia de um arraste:

| `cause`           | Nativo                                                                          |
| ----------------- | ------------------------------------------------------------------------------- |
| `'drag'`          | Soltar um arraste, ou um toque que segura um painel fechando                    |
| `'backdrop'`      | Tocar o backdrop                                                                |
| `'back'`          | Voltar do Android: prévia confirmada, tecla voltar ou navegação por três botões |
| `'accessibility'` | As ações Expandir, Recolher e Fechar do handle                                  |
| `'program'`       | `open`, `snapTo`, `expand`, `collapse` ou `dismiss`                             |

`onDismiss` recebe a causa que iniciou o fechamento que ele conclui; um `dismiss()` durante esse fechamento não a substitui. A causa é um argumento extra no fim, então callbacks sem parâmetros ou só com `point` continuam funcionando em TypeScript e JavaScript. `SheetChangeCause` é exportado por `@rafaelaugusto/jolt/bottom-sheet`.

`onBack` roda antes de o voltar fechar um sheet aberto que pode ser fechado. Retorne `false` para mantê-lo aberto, por exemplo enquanto um formulário ou o roteador da aplicação reivindica o voltar:

```ts
const sheet = bottomSheet(panel, {
  backdrop,
  onBack: () => !draft.hasChanges, // false mantém o sheet aberto
  onDismiss: (cause) => console.log('fechado por', cause),
})
```

- Com prévia, `onBack` roda uma vez, quando o gesto confirma. Se retornar `false`, o painel volta da posição da prévia ao seu snap com a mola do sheet, o backdrop acompanha, e nem `onChange` nem `onDismiss` rodam. Um gesto cancelado não o chama.
- Sem prévia (tecla voltar, navegação por três botões, abaixo da API 34, Reduzir movimento ou `predictiveBack: false`), `onBack` roda quando o voltar chega. Se retornar `false`, o sheet consome esse voltar e fica onde está: listeners de `activityBackPressedEvent` e handlers anteriores não são avisados, então um voltar recusado não sai também da página.
- Qualquer outro retorno, inclusive `undefined`, fecha com a causa `'back'`. Se `onBack` lançar um erro, ele é escrito no `Trace` e o sheet fecha, para que o voltar nunca fique preso.

`onBack` não é chamado para um sheet fechado ou que não pode ser fechado, nem para o voltar que esconde o teclado. O iOS não tem voltar do sistema, então ele nunca roda lá.

<Clip name="bottom-sheet-back-reason-android" caption="Emulador Android 16 (API 36): com Hold back ligado, onBack retorna false e o painel da prévia volta ao snap de 50%; desligado, o mesmo voltar confirma e informa 'back'; depois, um arraste para baixo informa 'drag'. Gestos de voltar do sistema injetados e toques via adb, velocidade original. Não é um aparelho físico." />

O [`bottomSheet`](./web-platforms#sheet) da Web informa as mesmas causas. Escape no handle informa `'back'`, e ArrowUp, ArrowDown, Home e End no handle informam `'accessibility'`. Ele não tem `onBack`: o navegador não deixa a página recusar uma navegação de volta antes que ela aconteça, e não há gesto do sistema para prever. Para manter o sheet aberto no Escape, chame `preventDefault()` num listener `keydown` de captura em um ancestral do handle; o sheet ignora uma tecla cujo padrão foi impedido.

O [`JoltSheetModel`](./swiftui-geometry) do SwiftUI aceita `onChange: { point, cause in }` com `JoltSheetCause` e os mesmos cinco casos. O botão do handle, as ações de acessibilidade e as setas do macOS informam `.accessibility`, e o Escape do macOS informa `.back`. O `onChange` de um parâmetro continua compilando. Não há `onDismiss`, nem `onBack`, porque o iOS não tem voltar do sistema.

## Acessibilidade e ciclo de vida

Desde a **0.1.0-rc.4** o handle recebe ações nativas: Expand quando existe um stop maior, Collapse quando existe um menor e Dismiss quando o sheet pode ser fechado, então um sheet de um snap só oferece Dismiss e o conjunto acompanha o stop selecionado. Ações existentes são preservadas. Traduza os textos com `accessibility: { label, expand, collapse, dismiss, value }`, em que `value(point)` formata o valor falado de cada stop e de `null` quando fechado ([texto de acessibilidade](./accessibility-text) lista os padrões de cada plataforma); sem ele o nome do stop é falado, e nada para um único stop. O voltar nativo só é interceptado enquanto o sheet está aberto e carregado. `returnFocus` indica o controle que deve recuperar o foco após o fechamento; sem ele, a receita captura o foco nativo atual. Reduced Motion segue a configuração do Jolt e a preferência do sistema.

O controle expõe `isOpen`, `snapPoint`, `visibleHeight`, `paused` e `disposed`, além de `open`, `snapTo`, `expand`, `collapse`, `dismiss`, `remeasure`, `pause`, `play` e `dispose`. `onChange(point, cause)` informa o snap escolhido, ou `null` ao solicitar fechamento, com [sua causa](#change-cause); `onDismiss(cause)` espera a conclusão.

O unload libera sessão de gestos, bindings e assinatura do teclado; o reload reconecta as mesmas views. O descarte restaura as propriedades de layout/acessibilidade administradas pela receita. Não anime simultaneamente o Y do painel ou a opacidade do backdrop com outro owner.

A primeira versão suporta painel dentro da página e o `ScrollView` vertical do core. Modal nativo, plugins de listas virtualizadas e transferência de scroll entre janelas exigem outros adaptadores. Os testes nativos exercitam ações de acessibilidade e foco; uma auditoria completa de navegação VoiceOver/TalkBack em aparelhos físicos é separada destas gravações em simulador.

Com o snap `content`, a receita alinha o conteúdo ao topo para manter a altura intrínseca de listas curtas. `dispose()` restaura também esse alinhamento.

[Receitas nativas completas](recipes.md)
