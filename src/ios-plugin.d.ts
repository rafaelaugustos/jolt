declare class JoltPointerInput extends NSObject {
  static attachChange(
    view: UIView,
    change: (
      x: number,
      y: number,
      width: number,
      height: number,
      active: boolean,
    ) => void,
  ): JoltPointerInput | null
  refresh(): void
  dispose(): void
}
declare class JoltBatchDrawing extends CALayer {
  static attach(view: UIView): JoltBatchDrawing
  static liveCount(): number
  readonly lastError: string
  apply(program: string): boolean
  resize(): void
  dispose(): void
}
declare class JoltBlur extends NSObject {
  static attachOptions(view: UIView, options: string): JoltBlur
  static liveCount(): number
  static activeCount(): number
  paint(amount: number): void
  play(program: string): void
  controlPaused(time: number, paused: boolean): void
  resize(): void
  snapshot(): string
  dispose(): void
}
declare class JoltSensorSource extends NSObject {
  static createOptionsOnState(
    kind: string,
    options: string,
    changed: () => void,
  ): JoltSensorSource
  static activeCount(): number
  static sourceCount(): number
  connectIndex(node: JoltLiveSpring, index: number): void
  setEnabledPaused(active: boolean, paused: boolean): void
  snapshot(): string
  recenter(): void
  replay(trace: string): void
  replayManual(trace: string, manual: boolean): void
  replayState(): string
  advanceReplay(milliseconds: number): void
  pauseReplay(): void
  playReplay(): void
  stopReplay(): void
  dispose(): void
}
declare class JoltScrollHeader extends NSObject {
  setRefreshing(value: boolean): void
  setIndicatorVisibleColorBackground(
    visible: boolean,
    color: number,
    background: number,
  ): void
  setRows(views: NSArray<UIView>): void
  static attachNodeHeaderTitleToolbarTitleToolbarDiagnosticOptionsOnState(
    list: UIScrollView,
    node: JoltLiveSpring,
    header: UIView,
    title: UIView,
    toolbarTitle: UIView,
    toolbar: UIView,
    diagnostic: UILabel | null,
    options: string,
    onState: () => void,
  ): JoltScrollHeader
  static activeCount(): number
  configure(options: string): void
  snapshot(): string
  scrollAnimated(offset: number, animated: boolean): void
  setEnabled(value: boolean): void
  dispose(): void
}
declare class JoltMotionProbe extends NSObject {
  static startViewCapacityHertz(
    view: UIView,
    capacity: number,
    hertz: number,
  ): JoltMotionProbe
  static activeCount(): number
  drain(): string
  dispose(): void
}
declare class JoltReorderHandle extends UIButton {
  onMove: ((direction: number) => void) | null
}
declare class JoltRealizedReorder extends NSObject {
  static supportsAxes(): boolean
  recognizer(kind: string): UIGestureRecognizer | null
  static attachContainerOptionsOnState(
    scroll: UIScrollView,
    container: UIView,
    options: string,
    callback: (state: number, from: number, to: number) => void,
  ): JoltRealizedReorder
  static activeCount(): number
  setRowsHandles(rows: NSArray<UIView>, handles: NSArray<UIView>): void
  setEnabled(value: boolean): void
  setReducedMotion(value: boolean): void
  cancel(): void
  dispose(): void
}
declare class JoltReorderSession extends NSObject {
  static supportsCollections(): boolean
  recycle(view: UIView): void
  recognizer(kind: string): UIGestureRecognizer | null
  static attachOptionsOnState(
    list: UIScrollView,
    options: string,
    callback: (state: number, index: number, toIndex: number) => void,
  ): JoltReorderSession
  readonly active: boolean
  registerHandle(view: UIView): void
  setEnabled(enabled: boolean): void
  setReducedMotion(reduced: boolean): void
  cancel(): void
  dispose(): void
}
declare class JoltGestureSession extends NSObject {
  recognizer(kind: string): UIGestureRecognizer | null
  static supportsScrollAdapters(): boolean
  static supportsContactEvents(): boolean
  static supportsScrollReplay(): boolean
  static hasSession(surface: UIView): boolean
  replayScrollDeltaVelocity(phase: number, delta: number, velocity: number): void
  replayScrollOffset(offset: number): void
  static attachScrollXYScaleRotationOptionsOnState(
    surface: UIView,
    scroll: UIScrollView | null,
    x: JoltLiveSpring,
    y: JoltLiveSpring,
    scale: JoltLiveSpring,
    rotation: JoltLiveSpring,
    options: string,
    onState: (state: number, velocityX: number, velocityY: number) => void,
  ): JoltGestureSession
  readonly active: boolean
  cancel(): void
  refreshScrollDelegate(): void
  setEnabled(value: boolean): void
  settleXYScaleRotationAnimated(
    x: number,
    y: number,
    scale: number,
    rotation: number,
    animated: boolean,
  ): void
  updateLeftRightTopBottom(left: number, right: number, top: number, bottom: number): void
  dispose(): void
}
declare class JoltInteractionGraph extends NSObject {
  static supported(): boolean
  static attachInputsBindingsViewsReducedOnEvent(
    packed: string,
    inputs: NSArray<UIView>,
    bindings: string,
    views: NSArray<UIView>,
    reduced: boolean,
    onEvent: (event: number, value: number) => void,
  ): JoltInteractionGraph
  readonly frames: number
  readonly events: number
  value(node: number): number
  velocity(node: number): number
  toTargetVelocityAnimated(
    node: number,
    target: number,
    velocity: number,
    animated: boolean,
  ): boolean
  recognizer(input: number): UIGestureRecognizer | null
  replaceBindings(packed: string, bindings: string): void
  setReduced(reduced: boolean): void
  setEnabled(enabled: boolean): void
  cancel(): void
  dispose(): void
}
declare class JoltGestureLink extends NSObject {
  static connectOtherRelation(
    first: UIGestureRecognizer,
    second: UIGestureRecognizer,
    relation: string,
  ): JoltGestureLink
  static detach(recognizer: UIGestureRecognizer): void
  dispose(): void
}
declare class JoltLiveSpring extends NSObject {
  bindImageParameter(effect: JoltImageEffect, parameter: string): JoltLiveSpringBinding
  static createStiffnessDampingMassRestDeltaRestSpeedReduced(
    initial: number,
    stiffness: number,
    damping: number,
    mass: number,
    restDelta: number,
    restSpeed: number,
    reduced: boolean,
  ): JoltLiveSpring
  static activeCount(): number
  static nodeCount(): number
  static sync(view: UIView): void
  readonly position: number
  readonly velocity: number
  readonly moving: boolean
  computeProgram(sources: NSArray<JoltLiveSpring>, program: string): void
  followMappings(source: JoltLiveSpring, mappings: string): void
  updateInput(snapshot: string): void
  setInputsRest(snapshots: string, rest: number): void
  setTarget(value: number): void
  setReduced(value: boolean): void
  setPaused(value: boolean): void
  rest(): void
  bindPropertyMappings(
    view: UIView,
    property: string,
    mappings: string,
  ): JoltLiveSpringBinding
  dispose(): void
}
declare class JoltLiveSpringBinding extends NSObject {
  readonly value: number
  setLayers(inputs: string): void
  cancel(): void
}
declare class JoltInteractiveAnimation extends NSObject {
  static startViewLayersKeyPathValuesTimesDurationDelayRepeatReverseFinalValueStartedAtCompletion(
    view: UIView,
    layers: NSArray<CALayer>,
    keyPath: string,
    values: NSArray<number>,
    times: NSArray<number>,
    duration: number,
    delay: number,
    repeat: number,
    reverse: boolean,
    finalValue: number,
    startedAt: number,
    completion: (completed: boolean) => void,
  ): JoltInteractiveAnimation
  static syncViewExcluding(view: UIView, keyPath: string | null): void
  static valueForViewKeyPath(view: UIView, keyPath: string): number | null
  static activeCount(): number
  readonly elapsed: number
  controlPaused(elapsed: number, paused: boolean): void
  cancel(): void
}
declare class JoltImageScrollBinding extends NSObject {
  static attachEffectScrollParameterConfiguration(
    effect: JoltImageEffect,
    scroll: UIScrollView,
    parameter: string,
    config: string,
  ): JoltImageScrollBinding
  cancel(): void
}
declare class JoltImageEffect extends NSObject {
  readonly nativeParameterWrites: number
  readonly resizeCount: number
  readonly peakTextureBytes: number
  readonly videoFrames: number
  readonly videoTime: number
  readonly videoStatus: string
  readonly renderCpuMs: number
  readonly renderGpuMs: number
  static processMemoryBytes(): number
  resize(): boolean
  configureMask(config: string): void
  setParameterValue(parameter: string, value: number): void
  setSuspended(value: boolean): void
  setVideoLoopPaused(path: string | null, loop: boolean, paused: boolean): boolean
  pauseVideo(): void
  playVideo(): void
  stopPreservingImage(): void
  static createWithViewDestinationModeOriginXOriginYAmplitudeRadiusDurationSeedListener(
    image: UIImageView,
    destination: UIImage | null,
    mode: number,
    x: number,
    y: number,
    amplitude: number,
    radius: number,
    duration: number,
    seed: number,
    listener: (completed: boolean, progress: number) => void,
  ): JoltImageEffect | null
  readonly progress: number
  readonly paused: boolean
  readonly frames: number
  readonly longestFrame: number
  readonly frameIntervalsMs: NSArray<number>
  readonly textureBytes: number
  play(endpoint: number): void
  pause(): void
  resume(): void
  seek(progress: number): void
  finish(endpoint: number): void
  stop(): void
}
declare class JoltPhotoZoom extends NSObject {
  recognizer(kind: string): UIGestureRecognizer | null
  static attachImageViewportMinimumMaximumDoubleTapDismissReducedBackdropChromeOnDismissOnSettled(
    image: UIImageView,
    viewport: UIView,
    minimum: number,
    maximum: number,
    doubleTap: number,
    dismiss: boolean,
    reduced: boolean,
    backdrop: UIView | null,
    chrome: UIView | null,
    onDismiss: (
      x: number,
      y: number,
      scale: number,
      velocity: number,
      progress: number,
    ) => void,
    onSettled: (x: number, y: number, scale: number) => void,
  ): JoltPhotoZoom
  readonly x: number
  readonly y: number
  readonly scale: number
  readonly dismissProgress: number
  readonly dismissPending: boolean
  zoomFocusXFocusYAnimated(scale: number, x: number, y: number, animated: boolean): void
  reset(animated: boolean): void
  requestDismiss(): void
  setReduced(value: boolean): void
  setActive(value: boolean): void
  layout(): void
  stop(): void
}

declare class JoltPropertySink extends NSObject {
  static scalarTargetKeyPath(target: NSObject, keyPath: string): JoltPropertySink
  readonly dimensions: number
  readonly alive: boolean
  readonly compiled: boolean
  read(): NSArray<number>
  write(values: NSArray<number>): void
  dispose(): void
}
declare class JoltPropertyPlayer extends NSObject {
  static startSinkTimesValuesFinalValueDurationDelayRepeatReverseCompletion(
    sink: JoltPropertySink,
    times: NSArray<number>,
    values: NSArray<number>,
    finalValue: NSArray<number>,
    duration: number,
    delay: number,
    repeat: number,
    reverse: boolean,
    completion: (completed: boolean) => void,
  ): JoltPropertyPlayer
  readonly elapsed: number
  readonly frames: number
  static activeCount(): number
  controlPaused(time: number, paused: boolean): void
  cancel(): void
}
declare class JoltReferenceProperties extends NSObject {
  static sceneFieldOfView(camera: NSObject): JoltPropertySink
  static sceneCameraSinkCount(): number
  static sceneCameraWriteCount(): number
  static mapCoordinate(target: NSObject): JoltPropertySink
  static mapCamera(target: NSObject): JoltPropertySink
  static scenePose(target: NSObject): JoltPropertySink
  static sceneLightIntensity(target: NSObject): JoltPropertySink
  static sceneLightColor(target: NSObject): JoltPropertySink
  static sceneMaterialTransparency(target: NSObject): JoltPropertySink
  static sceneMaterialDiffuse(target: NSObject): JoltPropertySink
  static sceneMaterialEmission(target: NSObject): JoltPropertySink
  static sceneAppearanceSinkCount(): number
  static sceneAppearanceWriteCount(): number
}

declare class JoltSceneShaderProperties extends NSObject {
  static environmentError(
    scene: NSObject,
    error: interop.Reference<NSError>,
  ): JoltPropertySink | null
  static uniformNameConfigurationError(
    target: NSObject,
    name: string,
    configuration: string,
    error: interop.Reference<NSError>,
  ): JoltPropertySink | null
  static sinkCount(): number
  static writeCount(): number
}

declare class JoltSharedLayoutFlight extends UIView {
  prepareExit(): void
  holdPageMaxPixels(page: UIView, maxPixels: number): boolean
  fadeOnEnd(duration: number, onEnd: (completed: boolean) => void): void
  static captureNavigationImageRadiusMaxPixels(
    view: UIView,
    radius: number,
    maxPixels: number,
  ): JoltSharedLayoutFlight | null
  static captureClippedNavigationImageRadiusMaxPixels(
    view: UIView,
    radius: number,
    maxPixels: number,
  ): JoltSharedLayoutFlight | null
  prepareNavigationImageRadiusMaxPixels(
    view: UIView,
    radius: number,
    maxPixels: number,
  ): string | null
  static captureImageRadiusMaxPixels(
    view: UIView,
    image: boolean,
    radius: number,
    maxPixels: number,
  ): JoltSharedLayoutFlight | null
  static activeCount(): number
  pixels(): number
  state(): string
  prepareImageRadiusMaxPixels(
    view: UIView,
    image: boolean,
    radius: number,
    maxPixels: number,
  ): string | null
  freeze(maxPixels: number): boolean
  playOnEnd(configuration: string, onEnd: (completed: boolean) => void): void
  dispose(): void
}
declare class JoltInteractiveNavigation extends NSObject {
  sharedEnabled: boolean
  sharedDeferred: boolean
  completeSharedPreparation(): void
  prepareSharedFromToImageFromRadiusToRadiusMaxPixels(
    from: UIView,
    to: UIView,
    image: boolean,
    fromRadius: number,
    toRadius: number,
    maxPixels: number,
  ): boolean
  static attachStiffnessDampingMassShouldBeginOnEvent(
    nav: UINavigationController,
    stiffness: number,
    damping: number,
    mass: number,
    shouldBegin: () => boolean,
    onEvent: (event: number) => void,
  ): JoltInteractiveNavigation
  static activeCount(): number
  static recognizerCount(): number
  readonly interactive: boolean
  readonly progress: number
  readonly velocity: number
  prepareOperationPresentedReducedTimeScale(
    operation: number,
    presented: UIViewController,
    reduced: boolean,
    timeScale: number,
  ): void
  sync(): void
  cancel(): void
  disposeRestoringSwipe(enabled: boolean): void
}
declare class JoltInteractiveModal extends NSObject {
  static attachStiffnessDampingMassShouldBeginOnEvent(
    controller: UIViewController,
    stiffness: number,
    damping: number,
    mass: number,
    shouldBegin: () => boolean,
    onEvent: (event: number) => void,
  ): JoltInteractiveModal
  static activeCount(): number
  static recognizerCount(): number
  readonly interactive: boolean
  readonly progress: number
  readonly velocity: number
  preparePresentingReducedTimeScale(
    presenting: boolean,
    reduced: boolean,
    timeScale: number,
  ): void
  cancel(): void
  dispose(): void
}

declare class JoltCircleWorld extends NSObject {
  static createOptions(container: UIView, options: string): JoltCircleWorld
  static worldCount(): number
  static activeCount(): number
  connectIndex(view: UIView, index: number): void
  setEnabled(active: boolean): void
  resizeHeight(width: number, height: number): void
  impulseXY(index: number, x: number, y: number): void
  attachOptions(index: number, options: string): void
  springOptions(slot: number, options: string): void
  snapToTarget(index: number, target: number): void
  reset(): void
  supportsPointerSpring(): boolean
  snapshot(): string
  dispose(): void
}

declare class JoltLivePaint extends NSObject {
  static configureConfigBorder(view: UIView, config: string, border: CALayer | null): void
  static refreshConfigBorder(view: UIView, config: string, border: CALayer | null): void
}
declare class JoltPressInput extends UIGestureRecognizer {
  static attachChange(view: UIView, change: (action: string) => void): JoltPressInput
  dispose(): void
}

declare class JoltScrollSource extends NSObject {
  setProfiling(enabled: boolean): void
  static attachNodeHorizontalChanged(
    source: UIScrollView,
    node: JoltLiveSpring,
    horizontal: boolean,
    changed: () => void,
  ): JoltScrollSource
  static activeCount(): number
  setEnabled(value: boolean): void
  setObserving(value: boolean): void
  refresh(): void
  snapshot(): string
  dispose(): void
}

declare class JoltKeyframeCurve extends NSObject {
  static curveWithValuesTimes(
    values: NSArray<number>,
    times: NSArray<number>,
  ): JoltKeyframeCurve
}

declare class JoltKeyframePlayback extends NSObject {
  static setHandler(handler: ((identifier: number) => void) | null): void
  static addToViewLayerShadowKeyKeyPathCurveDurationRepeatCountAutoreversesBeginTimeRemovedOnCompletionCompletion(
    view: UIView,
    layer: CALayer,
    shadow: CALayer | null,
    key: string,
    keyPath: string,
    curve: JoltKeyframeCurve,
    duration: number,
    repeatCount: number,
    autoreverses: boolean,
    beginTime: number,
    removedOnCompletion: boolean,
    completion: number,
  ): void
  static addToViewLayerShadowKeyKeyPathCurveDurationRepeatCountAutoreversesBeginTimeRemovedOnCompletionFrameRateCompletion?(
    view: UIView,
    layer: CALayer,
    shadow: CALayer | null,
    key: string,
    keyPath: string,
    curve: JoltKeyframeCurve,
    duration: number,
    repeatCount: number,
    autoreverses: boolean,
    beginTime: number,
    removedOnCompletion: boolean,
    frameRate: number,
    completion: number,
  ): void
}

declare class JoltTouchPrediction extends UIGestureRecognizer {
  static attachToView(view: UIView): JoltTouchPrediction
  readonly offsetX: number
  readonly offsetY: number
  detach(): void
}
