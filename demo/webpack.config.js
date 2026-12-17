const { resolve } = require('path')
const webpack = require('@nativescript/webpack')
const { execFileSync } = require('child_process')
const { JoltWebpackPlugin } = require('../dist/compiler/webpack.js')

module.exports = (env) => {
  webpack.init(env)

  webpack.chainWebpack((config) => {
    config.plugin('jolt-playback-efficiency').use(require('webpack').DefinePlugin, [
      {
        __PLAYBACK_EFFICIENCY_BUILD__: JSON.stringify({
          commit: execFileSync('git', ['rev-parse', 'HEAD'], {
            cwd: __dirname,
            encoding: 'utf8',
          }).trim(),
          dirty: !!execFileSync('git', ['status', '--porcelain'], {
            cwd: __dirname,
            encoding: 'utf8',
          }).trim(),
          jolt: require('../package.json').version,
          core: require('@nativescript/core/package.json').version,
          webpack: require('webpack/package.json').version,
          nativeScriptWebpack: require('@nativescript/webpack/package.json').version,
          runtime: require(
            env.android
              ? '@nativescript/android/package.json'
              : '@nativescript/ios/package.json',
          ).version,
          mode: config.get('mode'),
          sourcesSha256: require('crypto')
            .createHash('sha256')
            .update(
              [
                '../src/engine.ts',
                '../src/driver/android.ts',
                '../platforms/android/java/org/rafaelaugusto/jolt/KeyframeFactory.java',
                '../benchmarks/android-playback-efficiency.ts',
                '../benchmarks/android-resource-profile.ts',
                '../benchmarks/playback-report.ts',
                'src/playback-report-writer.ts',
                'src/workers/playback-report.worker.ts',
                'native-fixture/platforms/android/java/org/rafaelaugusto/jolt/fixture/PlaybackEfficiencyProbe.java',
              ]
                .map((path) => require('fs').readFileSync(resolve(__dirname, path)))
                .join('\n'),
            )
            .digest('hex'),
        }),
      },
    ])
    // Static presets and animate() calls play curves sampled during the build;
    // --env.noCurveTables builds the same app sampling them at runtime.
    if (!env.noCurveTables)
      config.plugin('jolt-compile').use(JoltWebpackPlugin, [
        {
          platform: 'nativescript',
          include: [
            resolve(__dirname, 'src'),
            resolve(__dirname, '../benchmarks/stagger-startup.ts'),
            resolve(__dirname, '../benchmarks/sequence-tables.ts'),
          ],
        },
      ])
    config.resolve.alias
      .set(
        '@rafaelaugusto/jolt/compiled$',
        resolve(__dirname, '../dist/core/curve-tables.js'),
      )
      .set('@rafaelaugusto/jolt/rig$', resolve(__dirname, '../dist/rig/index.js'))
      .set('@rafaelaugusto/jolt/glass$', resolve(__dirname, '../dist/glass/index.js'))
      .set('@rafaelaugusto/jolt/blur$', resolve(__dirname, '../dist/blur/index.js'))
      .set('@rafaelaugusto/jolt/shapes$', resolve(__dirname, '../dist/shapes/index.js'))
      .set('@rafaelaugusto/jolt/physics$', resolve(__dirname, '../dist/physics/index.js'))
      // Jolt from this repository: run `npm run dev` at the root
      .set('@rafaelaugusto/jolt/sensors$', resolve(__dirname, '../dist/sensors/index.js'))
      .set('@rafaelaugusto/jolt$', resolve(__dirname, '../dist/index.js'))
      .set(
        '@rafaelaugusto/jolt/interaction$',
        resolve(__dirname, '../dist/interaction/index.js'),
      )
      .set('@rafaelaugusto/jolt/engine$', resolve(__dirname, '../dist/full-engine.js'))
      .set(
        '@rafaelaugusto/jolt/gestures$',
        resolve(__dirname, '../dist/gestures/index.js'),
      )
      .set(
        '@rafaelaugusto/jolt/bottom-sheet$',
        resolve(__dirname, '../dist/bottom-sheet/index.js'),
      )
      .set('@rafaelaugusto/jolt/audio$', resolve(__dirname, '../dist/audio/index.js'))
      .set(
        '@rafaelaugusto/jolt/inspector$',
        resolve(__dirname, '../dist/inspector/index.js'),
      )
      .set('@rafaelaugusto/jolt/native$', resolve(__dirname, '../dist/native/index.js'))
      .set('@rafaelaugusto/jolt/reorder$', resolve(__dirname, '../dist/reorder/index.js'))
      .set(
        '@rafaelaugusto/jolt/shared-layout$',
        resolve(__dirname, '../dist/shared-layout/index.js'),
      )
      .set(
        '@rafaelaugusto/jolt/shared-navigation$',
        resolve(__dirname, '../dist/shared-navigation/index.js'),
      )
      .set(
        '@rafaelaugusto/jolt/interactive-navigation$',
        resolve(__dirname, '../dist/interactive-navigation/index.js'),
      )
      .set(
        '@rafaelaugusto/jolt/predictive-back$',
        resolve(__dirname, '../dist/predictive-back/index.js'),
      )
      .set('@rafaelaugusto/jolt/testing$', resolve(__dirname, '../dist/testing/index.js'))
      .set(
        '@rafaelaugusto/jolt/testing/native$',
        resolve(__dirname, '../dist/testing/native.js'),
      )
      .set('@rafaelaugusto/jolt/vue$', resolve(__dirname, '../dist/vue/index.js'))
      // sharing this app's copy of NativeScript and Vue
      .set('@nativescript/core', resolve(__dirname, 'node_modules/@nativescript/core'))
      .set('nativescript-vue', resolve(__dirname, 'node_modules/nativescript-vue'))

    if (env.acceptanceMetrics) {
      if (!env.production || env.hmr)
        throw new Error('Acceptance metrics require production JavaScript without HMR.')
      config
        .entry('bundle')
        .clear()
        .add('@nativescript/core/globals/index')
        .add('@nativescript/core/bundle-entry-points')
        .add(resolve(__dirname, '../benchmarks/acceptance-closure/native-metrics.ts'))
      if (env.android)
        config
          .entry('bundle')
          .add('@nativescript/core/ui/frame')
          .add('@nativescript/core/ui/frame/activity')
    }
    if (
      env.bindingBenchmark ||
      env.benchmark ||
      env.fadeBenchmark ||
      env.busyBenchmark ||
      env.renderThreadBenchmark ||
      env.motionChecks ||
      env.dragChecks ||
      env.interactionChecks ||
      env.interactionLifecycle ||
      env.layoutChecks ||
      env.graphPrograms ||
      env.loaderBusy ||
      env.sequenceTables
    ) {
      if (
        env.hmr ||
        process.env.JOLT_BENCHMARK !== '1' ||
        (env.bindingBenchmark && process.env.JOLT_BINDING_BENCHMARK !== '1') ||
        ((env.fadeBenchmark || env.busyBenchmark || env.renderThreadBenchmark) &&
          !env.android) ||
        [
          env.bindingBenchmark,
          env.benchmark,
          env.fadeBenchmark,
          env.busyBenchmark,
          env.renderThreadBenchmark,
          env.motionChecks,
          env.dragChecks,
          env.interactionChecks,
          env.interactionLifecycle,
          env.layoutChecks,
          env.graphPrograms,
          env.loaderBusy,
          env.sequenceTables,
        ].filter(Boolean).length !== 1
      ) {
        throw new Error(
          'Use JOLT_BENCHMARK=1 and --no-hmr with one benchmark flag. --env.fadeBenchmark, --env.busyBenchmark and --env.renderThreadBenchmark require Android; --env.bindingBenchmark also requires JOLT_BINDING_BENCHMARK=1.',
        )
      }
      config
        .entry('bundle')
        .clear()
        .add('@nativescript/core/globals/index')
        .add('@nativescript/core/bundle-entry-points')
        .add(
          resolve(
            __dirname,
            env.graphPrograms
              ? '../benchmarks/graph-programs.ts'
              : env.loaderBusy
                ? '../benchmarks/loader-busy.ts'
                : env.sequenceTables
                  ? '../benchmarks/sequence-tables.ts'
                  : env.bindingBenchmark
                    ? '../benchmarks/binding-budgets.ts'
                    : env.layoutChecks
                      ? '../benchmarks/layout-lifecycle.ts'
                      : env.interactionLifecycle
                        ? '../benchmarks/interaction-lifecycle.ts'
                        : env.interactionChecks
                          ? '../benchmarks/interaction-probe.ts'
                          : env.dragChecks
                            ? '../benchmarks/drag-lifecycle.ts'
                            : env.motionChecks
                              ? '../benchmarks/motion-lifecycle.ts'
                              : env.busyBenchmark
                                ? '../benchmarks/android-busy.ts'
                                : env.renderThreadBenchmark
                                  ? '../benchmarks/android-renderthread.ts'
                                  : env.fadeBenchmark
                                    ? '../benchmarks/android-fade.ts'
                                    : '../benchmarks/stagger-startup.ts',
          ),
        )
      if (env.android) {
        config
          .entry('bundle')
          .add('@nativescript/core/ui/frame')
          .add('@nativescript/core/ui/frame/activity')
      }
      config.plugin('jolt-benchmark').use(require('webpack').DefinePlugin, [
        {
          __BENCHMARK_BUILD__: JSON.stringify({
            commit: execFileSync('git', ['rev-parse', 'HEAD'], {
              cwd: __dirname,
              encoding: 'utf8',
            }).trim(),
            dirty: !!execFileSync('git', ['status', '--porcelain'], {
              cwd: __dirname,
              encoding: 'utf8',
            }).trim(),
            jolt: require('../package.json').version,
            core: require('@nativescript/core/package.json').version,
            webpack: require('webpack/package.json').version,
            nativeScriptWebpack: require('@nativescript/webpack/package.json').version,
            runtime: require(
              env.android
                ? '@nativescript/android/package.json'
                : '@nativescript/ios/package.json',
            ).version,
            driverSha256: require('crypto')
              .createHash('sha256')
              .update(
                require('fs').readFileSync(
                  resolve(__dirname, '../src/driver/android.ts'),
                ),
              )
              .digest('hex'),
            busySourcesSha256: env.busyBenchmark
              ? require('crypto')
                  .createHash('sha256')
                  .update(
                    [
                      'src/busy-trial.ts',
                      'src/busy-work.ts',
                      'src/workers/busy.worker.ts',
                      '../benchmarks/android-busy.ts',
                    ]
                      .map((path) =>
                        require('fs').readFileSync(resolve(__dirname, path), 'utf8'),
                      )
                      .join('\n'),
                  )
                  .digest('hex')
              : undefined,
            bundleMode: config.get('mode'),
            builtAt: new Date().toISOString(),
          }),
        },
      ])
    }
  })

  return webpack.resolveConfig()
}
