# Laboratório de desempenho Web

Quanto custa iniciar mil animações? Um painel continua abrindo enquanto uma tarefa longa bloqueia o JavaScript? Medimos cada situação em um teste separado. O primeiro cronometra chamadas e callbacks. O segundo lê os pixels do navegador enquanto a página está bloqueada.

[Como reproduzir, código e amostras](https://github.com/rafaelaugustos/jolt/tree/main/benchmarks/stable-web) · 17 de dezembro de 2026 · Jolt 0.1.0 em desenvolvimento · Apple M4 Max com 64 GiB · Playwright 1.64.1, navegadores sem interface gráfica. Os arquivos incluem os hashes dos bundles. Usamos um Mac compartilhado e três repetições por caso. Diferenças pequenas podem mudar de ordem em outra execução.

Esta medição antecede os ajustes finais de restauração de estilos e limpeza. Os [hashes dos bundles e a etapa da medição](https://github.com/rafaelaugustos/jolt/tree/main/benchmarks/stable-web#recorded-samples) identificam o código testado.

## Início de uma animação em grupo {#scale}

O Chromium 156 desloca cada alvo visível por 120 px CSS em 600 ms, com velocidade constante. Cada teste começa em um contexto novo. Na última linha, abrimos um diálogo e, após 120 ms, filtramos 10.000 registros e substituímos 1.000 linhas de uma tabela. O teste simula a disputa pela thread principal sem carregar a Mavis.

| Alvos do Jolt    | Chamada | Primeira mudança |  p95 |  p99 | Thread | RAF em repouso |
| ---------------- | ------: | ---------------: | ---: | ---: | -----: | -------------: |
| 1                |     1,2 |             19,9 | 17,1 | 17,5 |   11,6 |              0 |
| 10               |     1,6 |             18,8 | 17,2 | 17,5 |   12,9 |              0 |
| 100              |     2,8 |             23,3 | 17,2 | 17,4 |   25,6 |              0 |
| 500              |     7,6 |             22,2 | 16,8 | 16,8 |   72,2 |              0 |
| 1000             |    13,9 |             30,7 | 17,3 | 17,6 |  128,8 |              0 |
| Diálogo + tabela |     1,2 |             16,5 | 17,2 | 17,5 |   23,5 |              0 |

Tempos em milissegundos. **Chamada** mede o agendamento síncrono. **Primeira mudança** vai do clique sintético à primeira leitura de um deslocamento de pelo menos 0,5 px no primeiro elemento. A leitura pode forçar o cálculo de estilos. **Thread** mede o tempo de processamento da thread do Chromium durante todo o teste, incluindo a instrumentação. **RAF em repouso** conta os callbacks de quadro da biblioteca durante 250 ms, a partir de 200 ms após o fim previsto.

Cada coluna mostra a mediana, exceto p95 e p99, calculados sobre todos os intervalos entre chamadas consecutivas da sonda de `requestAnimationFrame` durante o movimento. Esses intervalos indicam a disponibilidade da thread principal. Não medem a latência física de entrada nem contam quadros perdidos na tela. O [relatório completo](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/stable-web/results.md) inclui amostras do heap durante a animação e após a coleta de lixo, com os alvos ainda montados.

## O mesmo movimento em 1.000 elementos {#comparison}

Cada linha inclui apenas o código que aciona o DOM e suas dependências, empacotados pelo esbuild 0.28.2. O CSS inclui o script que instala os keyframes. Os bytes correspondem ao código-fonte minificado. **Avaliação** mede a configuração síncrona a partir de um script em memória, sem transferência de rede. Uma biblioteca pode adiar parte do trabalho até depois do retorno da chamada. Um valor de tempo igual a zero pode refletir a resolução do relógio.

| Implementação  | gzip B | Brotli B | Avaliação ms | Chamada ms | Primeira mudança ms | Thread ms |
| -------------- | -----: | -------: | -----------: | ---------: | ------------------: | --------: |
| CSS            |    198 |      144 |          0,2 |        0,8 |                30,9 |     134,1 |
| WAAPI          |    145 |      116 |          0,0 |        2,5 |                30,9 |     102,8 |
| Jolt           |  11193 |    10197 |          0,9 |       13,9 |                30,7 |     128,8 |
| Motion 15.0.2  |  30431 |    27735 |          2,0 |        8,2 |                26,7 |     109,7 |
| GSAP 3.15.1    |  27643 |    25046 |          2,3 |        0,3 |                17,5 |      74,2 |
| Anime.js 4.2.2 |  11106 |    10138 |          0,9 |        6,4 |                24,1 |      68,0 |

Com os mesmos 1.000 alvos na [RC.30](https://github.com/rafaelaugustos/jolt/commit/0cbefddbb2db8b139abaab2d1765d2075bc370c1), o Jolt mediu 10.645 bytes gzip. A carga do Mac subiu durante aquela rodada. O mesmo controle com WAAPI levou 55,5 ms até a primeira mudança naquela rodada e 30,9 ms nesta. Esses testes não permitem atribuir um ganho de velocidade à nova versão. A nova versão acrescenta 548 bytes gzip neste teste. Entre as mudanças está a [limpeza automática após a remoção de elementos do DOM](https://github.com/rafaelaugustos/jolt/blob/main/src/web/mounts.ts). A diferença em bytes abrange a implementação inteira. Compare a chamada, a primeira mudança e o teste completo em conjunto. A montagem de frameworks e o download pelo npm ficaram fora da medição.

## Com a thread principal ocupada {#busy-thread}

Uma chamada inicia o movimento. Após dois quadros, a página bloqueia o JavaScript. Cada célula indica **execuções com movimento / execuções com evidência suficiente**, em três tentativas. Exigimos pelo menos 3 px de deslocamento entre dois quadros internos, descartando 5 ms em cada extremidade. Um marcador independente confirma a chegada de quadros novos. O traço indica que não houve quadros válidos suficientes.

| Navegador    | Bloqueio | Painel com scroll | Painel com gestos | Carrossel com scroll | Carrossel com transform | Cabeçalho auto | Cabeçalho scheduler |
| ------------ | -------: | ----------------: | ----------------: | -------------------: | ----------------------: | -------------: | ------------------: |
| Chromium 156 |    50 ms |               2/2 |               0/2 |                  2/2 |                     1/1 |            3/3 |                 0/3 |
| Chromium 156 |   100 ms |               3/3 |               0/3 |                  3/3 |                     3/3 |            3/3 |                 0/3 |
| Chromium 156 |   300 ms |               3/3 |               0/3 |                  3/3 |                     3/3 |            3/3 |                 0/3 |
| Chromium 156 |   500 ms |               3/3 |               0/3 |                  3/3 |                     3/3 |            3/3 |                 0/3 |
| Chromium 156 |  1000 ms |               3/3 |               0/3 |                  3/3 |                     3/3 |            3/3 |                 0/3 |
| WebKit 27.2  |    50 ms |                 — |                 — |                    — |                       — |              — |                   — |
| WebKit 27.2  |   100 ms |               3/3 |               0/3 |                  3/3 |                     3/3 |            3/3 |                 0/3 |
| WebKit 27.2  |   300 ms |               3/3 |               0/3 |                  3/3 |                     3/3 |            3/3 |                 0/3 |
| WebKit 27.2  |   500 ms |               3/3 |               0/3 |                  3/3 |                     3/3 |            3/3 |                 0/3 |
| WebKit 27.2  |  1000 ms |               3/3 |               0/3 |                  3/3 |                     3/3 |            3/3 |                 0/3 |
| Firefox 157  |    50 ms |                 — |                 — |                    — |                       — |              — |                   — |
| Firefox 157  |   100 ms |               3/3 |               0/3 |                  3/3 |                     0/3 |            0/3 |                 0/3 |
| Firefox 157  |   300 ms |               3/3 |               0/3 |                  3/3 |                     0/3 |            0/3 |                 0/3 |
| Firefox 157  |   500 ms |               3/3 |               0/3 |                  3/3 |                     0/3 |            0/3 |                 0/3 |
| Firefox 157  |  1000 ms |               3/3 |               0/3 |                  2/2 |                     0/3 |            0/3 |                 0/3 |

O painel com rolagem avançou nas 38 execuções válidas. O painel com gestos ficou parado nas 38. Das 270 tentativas, 41 bloqueios de 50 ms não forneceram quadros suficientes. Em um teste de 1.000 ms do carrossel no Firefox, o marcador não avançou o suficiente para confirmar a leitura.

O painel pede explicitamente rolagem com encaixe. O cabeçalho automático usa `ScrollTimeline` no Chromium e no WebKit e recorre ao agendador no Firefox. O carrossel com transformação encerra o controle de arraste antes de chamar `animate()`. Esse resultado não prevê o comportamento de um arraste em curso. Veja as [gravações e os testes separados com toque e roda do mouse](./web-native-scrolling#measurements). As amostras indicam se o movimento avançou no intervalo capturado, sem quantificar a fluidez.

<Clip name="web-native-scrolling-header-chromium" :width="920" caption="Gravação separada no Chromium 156 no macOS, em velocidade original e com toque sintético. No bloqueio de 2 s ao final, o cabeçalho com timeline acompanha a lista enquanto o agendador espera." />

## O que mais pode continuar em movimento? {#coverage}

- [Progresso e parallax](./web-support) podem seguir a timeline do navegador quando os canais são compatíveis. Observadores em JavaScript e mapeamentos incompatíveis precisam do agendador. O posicionamento sticky do CSS pode fixar o cabeçalho independentemente dos efeitos em script.
- [Dispensar uma linha com um deslize](./web-native-scrolling) pode usar rolagem com encaixe. A remoção ainda depende do callback da aplicação. Os [indicadores de carregamento](./loaders#busy-thread) têm testes próprios de 300 ms. A validação em Android físico está pendente.
- [Transições de página](./web-parity) dependem do roteamento e dos eventos de gesto. Em [listas virtualizadas](./web-collections), a aplicação ainda precisa renderizar e reciclar linhas. Transformações já agendadas podem avançar independentemente desse trabalho.

## Evidências nativas {#native}

Um [estudo anterior com aparelhos físicos](https://github.com/rafaelaugustos/jolt/blob/main/benchmarks/results/2026-12-10-native-playback.md) mediu a chamada de uma animação escalonada de 200 linhas a partir do repouso. Foram 40,4–40,6 ms em um iPhone 17 Pro e 44,2 ms em um POCO M3 Pro 5G. No POCO houve apenas um par de execuções. Consulte a [demo da thread de interface no Android](./android-performance), a [comparação entre aplicativos](./comparison) e o [estudo de CPU e memória](./performance-study). Esses estudos usaram outras compilações e aparelhos. Este laboratório não mediu bateria, não executou testes novos em celulares nem classificou APIs nativas sob condições equivalentes.

<Clip name="android-performance-compact" caption="Demo anterior no emulador Android 15. Compare a reprodução normal, o bloqueio de 300 ms no JavaScript e o mesmo trabalho em um worker." />
