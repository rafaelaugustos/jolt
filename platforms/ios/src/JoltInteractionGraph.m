#import "JoltInteractionGraph.h"
#import "JoltInteractionCore.h"
#import "JoltGestureSession.h"
#import "JoltGestureLink.h"
#import "JoltLiveSpring.h"
#import "JoltPressInput.h"

@class JoltInteractionGraph;
@interface JoltGraphPan : NSObject <JoltGestureDriver>
@property(nonatomic, weak) JoltInteractionGraph *graph;
@property(nonatomic) NSInteger input;
@end

/** Pinch or rotation of one input; reports the change since the last callback. */
@interface JoltGraphTwoFinger : NSObject <UIGestureRecognizerDelegate>
@property(nonatomic, weak) JoltInteractionGraph *graph;
@property(nonatomic) NSInteger input;
@property(nonatomic) UIGestureRecognizer *recognizer;
@property(nonatomic, weak) UIView *view;
@end

@interface JoltInteractionGraph () <JoltFrameObserver> {
    JoltGraph *_core;
    int *_sinkNodes;
}
@property(nonatomic) NSArray<JoltLiveSpring *> *sinks;
@property(nonatomic) NSArray<UIView *> *boundViews;
@property(nonatomic) NSMutableArray<JoltLiveSpringBinding *> *bound;
@property(nonatomic) NSMutableArray<JoltGestureSession *> *sessions;
@property(nonatomic) NSMutableArray<JoltGraphPan *> *pans;
@property(nonatomic) NSMutableArray<JoltGraphTwoFinger *> *twoFingers;
@property(nonatomic) NSMutableArray<JoltPressInput *> *presses;
@property(nonatomic) NSMutableArray *recognizers;
@property(nonatomic) NSInteger framesBefore;
@property(nonatomic, copy, nullable) void (^onEvent)(NSInteger, double);
@property(nonatomic) BOOL disposed, enabled;
@property(nonatomic, readwrite) NSInteger events;
- (BOOL)live;
- (void)changed;
- (void)locate:(NSInteger)input x:(double)x y:(double)y;
- (void)contact:(NSInteger)input down:(BOOL)down cancelled:(BOOL)cancelled;
- (void)begin:(NSInteger)input;
- (void)move:(NSInteger)input x:(double)dx y:(double)dy velocityX:(double)vx velocityY:(double)vy;
- (void)end:(NSInteger)input velocityX:(double)vx velocityY:(double)vy cancelled:(BOOL)cancelled;
- (JoltGraph *)core;
@end

@implementation JoltGraphPan
- (void)gestureLocatedX:(double)x y:(double)y { [self.graph locate:self.input x:x y:y]; }
- (void)gestureContact:(BOOL)down cancelled:(BOOL)cancelled { [self.graph contact:self.input down:down cancelled:cancelled]; }
- (void)gestureBegan { [self.graph begin:self.input]; }
- (void)gestureMovedX:(double)dx y:(double)dy velocityX:(double)vx velocityY:(double)vy { [self.graph move:self.input x:dx y:dy velocityX:vx velocityY:vy]; }
- (void)gestureEndedVelocityX:(double)vx velocityY:(double)vy cancelled:(BOOL)cancelled { [self.graph end:self.input velocityX:vx velocityY:vy cancelled:cancelled]; }
@end

@implementation JoltGraphTwoFinger
- (void)changed:(UIGestureRecognizer *)gesture {
    JoltInteractionGraph *graph = self.graph;
    if (!graph || graph.disposed) return;
    BOOL pinch = [gesture isKindOfClass:UIPinchGestureRecognizer.class];
    UIPinchGestureRecognizer *pinching = (UIPinchGestureRecognizer *)gesture;
    UIRotationGestureRecognizer *rotating = (UIRotationGestureRecognizer *)gesture;
    double velocity = pinch ? pinching.velocity : rotating.velocity * 180 / M_PI;
    if (!isfinite(velocity)) velocity = 0;
    switch (gesture.state) {
        case UIGestureRecognizerStateBegan:
            if (!graph.live) return;
            JoltGraphBegin(graph.core, (int)self.input);
            __attribute__((fallthrough));
        case UIGestureRecognizerStateChanged:
            if (!graph.live) return;
            if (pinch) { JoltGraphPinch(graph.core, (int)self.input, pinching.scale, velocity); pinching.scale = 1; }
            else { JoltGraphRotate(graph.core, (int)self.input, rotating.rotation * 180 / M_PI, velocity); rotating.rotation = 0; }
            [graph changed];
            break;
        case UIGestureRecognizerStateEnded:
            JoltGraphEnd(graph.core, (int)self.input, velocity, 0, !graph.enabled);
            [graph changed];
            break;
        case UIGestureRecognizerStateCancelled:
        case UIGestureRecognizerStateFailed:
            JoltGraphEnd(graph.core, (int)self.input, 0, 0, YES);
            [graph changed];
            break;
        default: break;
    }
}
- (BOOL)gestureRecognizer:(UIGestureRecognizer *)gesture shouldReceiveTouch:(UITouch *)touch {
    JoltInteractionGraph *graph = self.graph;
    return graph && graph.live;
}
- (BOOL)gestureRecognizer:(UIGestureRecognizer *)first shouldRecognizeSimultaneouslyWithGestureRecognizer:(UIGestureRecognizer *)second {
    return [self.graph.recognizers containsObject:second];
}
- (void)dispose {
    UIGestureRecognizer *recognizer = self.recognizer;
    if (!recognizer) return;
    self.recognizer = nil;
    [JoltGestureLink detach:recognizer];
    [recognizer removeTarget:self action:@selector(changed:)];
    [self.view removeGestureRecognizer:recognizer];
}
@end

@implementation JoltInteractionGraph
+ (BOOL)supported { return YES; }

static double *JoltGraphNumbers(NSString *packed, int *count) {
    NSArray *numbers = [NSJSONSerialization JSONObjectWithData:[packed dataUsingEncoding:NSUTF8StringEncoding] options:0 error:nil];
    if (![numbers isKindOfClass:NSArray.class]) return NULL;
    double *data = malloc(sizeof(double) * MAX(1, numbers.count));
    for (NSUInteger i = 0; i < numbers.count; i++) {
        if (![numbers[i] isKindOfClass:NSNumber.class]) { free(data); return NULL; }
        data[i] = [numbers[i] doubleValue];
    }
    *count = (int)numbers.count;
    return data;
}

+ (instancetype)attach:(NSString *)packed inputs:(NSArray<UIView *> *)inputs bindings:(NSString *)bindings
                 views:(NSArray<UIView *> *)views reduced:(BOOL)reduced onEvent:(void (^)(NSInteger, double))onEvent {
    NSArray *list = [NSJSONSerialization JSONObjectWithData:[bindings dataUsingEncoding:NSUTF8StringEncoding] options:0 error:nil];
    int count = 0;
    double *data = JoltGraphNumbers(packed, &count);
    if (!data || ![list isKindOfClass:NSArray.class] || list.count != views.count) {
        free(data);
        [NSException raise:NSInvalidArgumentException format:@"Invalid interaction program"];
    }
    JoltGraph *core = JoltGraphCreate(data, count);
    free(data);
    if (!core) [NSException raise:NSInvalidArgumentException format:@"Invalid interaction program"];
    if ((NSInteger)inputs.count != core->inputCount) { JoltGraphFree(core); [NSException raise:NSInvalidArgumentException format:@"Every interaction input needs a view"]; }
    core->reduced = reduced;
    JoltInteractionGraph *graph = [self new];
    graph->_core = core; graph.enabled = YES; graph.onEvent = onEvent;
    graph.sessions = [NSMutableArray new]; graph.pans = [NSMutableArray new]; graph.presses = [NSMutableArray new];
    graph.twoFingers = [NSMutableArray new]; graph.recognizers = [NSMutableArray new];
    graph.boundViews = views; graph.bound = [NSMutableArray new];
    NSMutableArray<NSNumber *> *nodes = [NSMutableArray new];
    for (NSDictionary *binding in list) {
        NSInteger node = [binding[@"node"] integerValue];
        if (node < 0 || node >= core->nodeCount) { [graph dispose]; [NSException raise:NSInvalidArgumentException format:@"Binding node out of range"]; }
        if (![nodes containsObject:@(node)]) [nodes addObject:@(node)];
    }
    graph->_sinkNodes = calloc(MAX(1, nodes.count), sizeof(int));
    NSMutableArray<JoltLiveSpring *> *sinks = [NSMutableArray new];
    for (NSUInteger i = 0; i < nodes.count; i++) {
        int node = nodes[i].intValue;
        graph->_sinkNodes[i] = node;
        JoltLiveSpring *sink = [JoltLiveSpring create:core->nodes[node].state.position stiffness:100 damping:20 mass:1
                                            restDelta:JOLT_GRAPH_REST_DELTA restSpeed:JOLT_GRAPH_REST_SPEED reduced:YES];
        [sink drive:core->nodes[node].state.position velocity:0 present:NO];
        [sinks addObject:sink];
    }
    graph.sinks = sinks;
    @try {
        [graph bindAll:list];
        for (NSUInteger input = 0; input < inputs.count; input++) [graph attachInput:input view:inputs[input]];
    } @catch (NSException *error) {
        [graph dispose];
        @throw error;
    }
    [JoltLiveSpring observe:graph];
    return graph;
}

- (void)bindAll:(NSArray *)list {
    if (![list isKindOfClass:NSArray.class] || list.count != self.boundViews.count)
        [NSException raise:NSInvalidArgumentException format:@"Every interaction binding needs a view"];
    for (NSUInteger i = 0; i < list.count; i++) {
        NSDictionary *binding = list[i];
        int node = [binding[@"node"] intValue];
        NSInteger sink = NSNotFound;
        for (NSUInteger s = 0; s < self.sinks.count; s++) if (_sinkNodes[s] == node) sink = s;
        if (sink == NSNotFound) [NSException raise:NSInvalidArgumentException format:@"Binding node out of range"];
        id map = binding[@"map"];
        NSString *maps = @"[]";
        if ([map isKindOfClass:NSDictionary.class])
            maps = [[NSString alloc] initWithData:[NSJSONSerialization dataWithJSONObject:@[map] options:0 error:nil] encoding:NSUTF8StringEncoding];
        JoltLiveSpringBinding *next = [self.sinks[sink] bind:self.boundViews[i] property:binding[@"property"] mappings:maps];
        if (i < self.bound.count) { [self.bound[i] cancel]; self.bound[i] = next; }
        else [self.bound addObject:next];
    }
}

- (JoltGestureSession *)sessionFor:(UIView *)view axis:(int)axis input:(NSUInteger)input {
    NSString *options = [NSString stringWithFormat:@"{\"axis\":%d,\"threshold\":8,\"failOffset\":12,\"pinch\":false,\"rotate\":false,\"tap\":false,\"doubleTap\":false,\"contactEvents\":false,\"minX\":-1e9,\"maxX\":1e9,\"minY\":-1e9,\"maxY\":1e9,\"minScale\":0.25,\"maxScale\":4}", axis == 0 ? 1 : axis == 1 ? 2 : 3];
    JoltGestureSession *session = [JoltGestureSession attach:view scroll:nil x:nil y:nil scale:nil rotation:nil options:options onState:nil];
    JoltGraphPan *pan = [JoltGraphPan new];
    pan.graph = self; pan.input = input; session.driver = pan;
    [self.pans addObject:pan]; [self.sessions addObject:session];
    return session;
}

- (void)attachInput:(NSUInteger)input view:(UIView *)view {
    int kind = _core->inputKind[input];
    if (kind == JoltGraphPanInput) {
        JoltGestureSession *session = [self sessionFor:view axis:_core->inputAxis[input] input:input];
        [self.recognizers addObject:[session recognizer:@"pan"]];
    } else if (kind == JoltGraphPinchInput || kind == JoltGraphRotateInput) {
        JoltGraphTwoFinger *handler = [JoltGraphTwoFinger new];
        handler.graph = self; handler.input = input; handler.view = view;
        UIGestureRecognizer *recognizer = kind == JoltGraphPinchInput
            ? [[UIPinchGestureRecognizer alloc] initWithTarget:handler action:@selector(changed:)]
            : [[UIRotationGestureRecognizer alloc] initWithTarget:handler action:@selector(changed:)];
        recognizer.delegate = handler;
        handler.recognizer = recognizer;
        [view addGestureRecognizer:recognizer];
        [self.twoFingers addObject:handler];
        [self.recognizers addObject:recognizer];
    } else {
        __weak JoltInteractionGraph *weakSelf = self;
        JoltPressInput *press = [JoltPressInput attach:view change:^(NSString *action) {
            JoltInteractionGraph *graph = weakSelf;
            if (!graph || graph.disposed) return;
            BOOL down = [action isEqualToString:@"down"];
            if (down && !graph.enabled) return;
            JoltGraphPress(graph->_core, (int)input, down);
            [graph changed];
        }];
        [self.presses addObject:press];
        [self.recognizers addObject:press];
    }
}

- (JoltGraph *)core { return _core; }
- (BOOL)live { return !self.disposed && self.enabled; }
- (void)locate:(NSInteger)input x:(double)x y:(double)y { if (self.live) { JoltGraphLocate(_core, (int)input, x, y); [self changed]; } }
- (void)contact:(NSInteger)input down:(BOOL)down cancelled:(BOOL)cancelled {
    if (down ? self.live : !self.disposed) { JoltGraphContact(_core, (int)input, down, cancelled || !self.enabled); [self changed]; }
}
- (void)begin:(NSInteger)input { if (self.live) { JoltGraphBegin(_core, (int)input); [self changed]; } }
- (void)move:(NSInteger)input x:(double)dx y:(double)dy velocityX:(double)vx velocityY:(double)vy {
    if (self.live) { JoltGraphMove(_core, (int)input, dx, dy, vx, vy); [self changed]; }
}
- (void)end:(NSInteger)input velocityX:(double)vx velocityY:(double)vy cancelled:(BOOL)cancelled {
    if (!self.disposed) { JoltGraphEnd(_core, (int)input, vx, vy, cancelled || !self.enabled); [self changed]; }
}

- (void)present:(BOOL)apply {
    for (NSUInteger i = 0; i < self.sinks.count; i++) {
        JoltGraphNode *node = &_core->nodes[_sinkNodes[i]];
        [self.sinks[i] drive:node->state.position velocity:node->state.velocity present:apply];
    }
}
- (void)deliver {
    if (!_core->queued) return;
    int count = _core->queued;
    double *events = malloc(sizeof(double) * count);
    memcpy(events, _core->queue, sizeof(double) * count);
    _core->queued = 0;
    for (int i = 0; i + 1 < count && !self.disposed; i += 2) {
        self.events++;
        if (self.onEvent) self.onEvent((NSInteger)events[i], events[i + 1]);
    }
    free(events);
}
- (void)changed {
    if (self.disposed) return;
    [self present:YES];
    [self deliver];
    [JoltLiveSpring wake];
}
- (BOOL)frame:(double)now seconds:(double)seconds {
    if (self.disposed || !JoltGraphMoving(_core)) return NO;
    BOOL moving = JoltGraphStep(_core, seconds);
    [self present:NO];
    [self deliver];
    return moving && !self.disposed;
}
- (NSInteger)frames { return self.framesBefore + (_core ? (NSInteger)_core->frames : 0); }
- (double)value:(NSInteger)node { return _core && node >= 0 && node < _core->nodeCount ? _core->nodes[node].state.position : 0; }
- (double)velocity:(NSInteger)node { return _core && node >= 0 && node < _core->nodeCount ? _core->nodes[node].state.velocity : 0; }
- (BOOL)to:(NSInteger)node target:(double)target velocity:(double)velocity animated:(BOOL)animated {
    if (self.disposed) return NO;
    BOOL moved = JoltGraphTo(_core, (int)node, target, velocity, animated);
    [self changed];
    return moved;
}
- (UIGestureRecognizer *)recognizer:(NSInteger)input {
    if (self.disposed || input < 0 || input >= _core->inputCount) return nil;
    int kind = _core->inputKind[input];
    if (kind == JoltGraphPanInput)
        for (NSUInteger i = 0; i < self.pans.count; i++) if (self.pans[i].input == input) return [self.sessions[i] recognizer:@"pan"];
    if (kind == JoltGraphPinchInput || kind == JoltGraphRotateInput)
        for (JoltGraphTwoFinger *handler in self.twoFingers) if (handler.input == input) return handler.recognizer;
    if (kind == JoltGraphPressInput) {
        NSUInteger index = 0;
        for (NSInteger i = 0; i < input; i++) if (_core->inputKind[i] == JoltGraphPressInput) index++;
        return index < self.presses.count ? self.presses[index] : nil;
    }
    return nil;
}
- (void)replace:(NSString *)packed bindings:(NSString *)bindings {
    if (self.disposed) return;
    int count = 0;
    double *data = JoltGraphNumbers(packed, &count);
    JoltGraph *next = data ? JoltGraphCreate(data, count) : NULL;
    free(data);
    if (!next) [NSException raise:NSInvalidArgumentException format:@"Invalid interaction program"];
    BOOL same = next->inputCount == _core->inputCount && next->nodeCount == _core->nodeCount;
    for (int i = 0; same && i < _core->inputCount; i++) same = next->inputKind[i] == _core->inputKind[i] && next->inputAxis[i] == _core->inputAxis[i];
    if (!same) { JoltGraphFree(next); [NSException raise:NSInvalidArgumentException format:@"The replacement program has a different shape"]; }
    [self cancel];
    NSArray *list = [NSJSONSerialization JSONObjectWithData:[bindings dataUsingEncoding:NSUTF8StringEncoding] options:0 error:nil];
    @try { [self bindAll:list]; } @catch (NSException *error) { JoltGraphFree(next); @throw error; }
    next->reduced = _core->reduced;
    self.framesBefore += (NSInteger)_core->frames;
    JoltGraphFree(_core);
    _core = next;
    [self changed];
}
- (void)setReduced:(BOOL)reduced { if (!self.disposed) { _core->reduced = reduced; [self changed]; } }
- (void)setEnabled:(BOOL)enabled {
    if (self.disposed || _enabled == enabled) return;
    _enabled = enabled;
    if (!enabled) [self cancel];
}
- (void)cancel {
    if (self.disposed) return;
    for (JoltGestureSession *session in self.sessions) [session cancel];
    for (JoltGraphTwoFinger *handler in self.twoFingers)
        if (handler.recognizer.enabled) { handler.recognizer.enabled = NO; handler.recognizer.enabled = YES; }
    JoltGraphCancel(_core);
    [self changed];
}
- (void)dispose {
    if (self.disposed) return;
    for (JoltGestureSession *session in self.sessions) [session dispose];
    for (JoltPressInput *press in self.presses) [press dispose];
    for (JoltGraphTwoFinger *handler in self.twoFingers) [handler dispose];
    self.disposed = YES;
    [JoltLiveSpring unobserve:self];
    for (JoltLiveSpringBinding *binding in self.bound) [binding cancel];
    for (JoltLiveSpring *sink in self.sinks) [sink dispose];
    [self.sessions removeAllObjects]; [self.presses removeAllObjects]; [self.pans removeAllObjects];
    [self.twoFingers removeAllObjects]; [self.recognizers removeAllObjects]; [self.bound removeAllObjects];
    self.onEvent = nil;
}
- (void)dealloc {
    JoltGraphFree(_core);
    free(_sinkNodes);
}
@end
