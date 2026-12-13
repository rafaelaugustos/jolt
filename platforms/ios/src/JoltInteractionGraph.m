#import "JoltInteractionGraph.h"
#import "JoltInteractionCore.h"
#import "JoltGestureSession.h"
#import "JoltLiveSpring.h"
#import "JoltPressInput.h"

@class JoltInteractionGraph;
@interface JoltGraphPan : NSObject <JoltGestureDriver>
@property(nonatomic, weak) JoltInteractionGraph *graph;
@property(nonatomic) NSInteger input;
@end

@interface JoltInteractionGraph () <JoltFrameObserver> {
    JoltGraph *_core;
    int *_sinkNodes;
}
@property(nonatomic) NSArray<JoltLiveSpring *> *sinks;
@property(nonatomic) NSMutableArray<JoltGestureSession *> *sessions;
@property(nonatomic) NSMutableArray<JoltGraphPan *> *pans;
@property(nonatomic) NSMutableArray<JoltPressInput *> *presses;
@property(nonatomic, copy, nullable) void (^onEvent)(NSInteger, double);
@property(nonatomic) BOOL disposed, enabled;
@property(nonatomic, readwrite) NSInteger events;
- (void)contact:(NSInteger)input down:(BOOL)down;
- (void)begin:(NSInteger)input;
- (void)move:(NSInteger)input x:(double)dx y:(double)dy velocityX:(double)vx velocityY:(double)vy;
- (void)end:(NSInteger)input velocityX:(double)vx velocityY:(double)vy cancelled:(BOOL)cancelled;
@end

@implementation JoltGraphPan
- (void)gestureContact:(BOOL)down { [self.graph contact:self.input down:down]; }
- (void)gestureBegan { [self.graph begin:self.input]; }
- (void)gestureMovedX:(double)dx y:(double)dy velocityX:(double)vx velocityY:(double)vy { [self.graph move:self.input x:dx y:dy velocityX:vx velocityY:vy]; }
- (void)gestureEndedVelocityX:(double)vx velocityY:(double)vy cancelled:(BOOL)cancelled { [self.graph end:self.input velocityX:vx velocityY:vy cancelled:cancelled]; }
@end

@implementation JoltInteractionGraph
+ (BOOL)supported { return YES; }

+ (instancetype)attach:(NSString *)packed inputs:(NSArray<UIView *> *)inputs bindings:(NSString *)bindings
                 views:(NSArray<UIView *> *)views reduced:(BOOL)reduced onEvent:(void (^)(NSInteger, double))onEvent {
    NSArray *numbers = [NSJSONSerialization JSONObjectWithData:[packed dataUsingEncoding:NSUTF8StringEncoding] options:0 error:nil];
    NSArray *list = [NSJSONSerialization JSONObjectWithData:[bindings dataUsingEncoding:NSUTF8StringEncoding] options:0 error:nil];
    if (![numbers isKindOfClass:NSArray.class] || ![list isKindOfClass:NSArray.class] || list.count != views.count)
        [NSException raise:NSInvalidArgumentException format:@"Invalid interaction program"];
    double *data = malloc(sizeof(double) * MAX(1, numbers.count));
    for (NSUInteger i = 0; i < numbers.count; i++) {
        if (![numbers[i] isKindOfClass:NSNumber.class]) { free(data); [NSException raise:NSInvalidArgumentException format:@"Invalid interaction program"]; }
        data[i] = [numbers[i] doubleValue];
    }
    JoltGraph *core = JoltGraphCreate(data, (int)numbers.count);
    free(data);
    if (!core) [NSException raise:NSInvalidArgumentException format:@"Invalid interaction program"];
    if ((NSInteger)inputs.count != core->inputCount) { JoltGraphFree(core); [NSException raise:NSInvalidArgumentException format:@"Every interaction input needs a view"]; }
    core->reduced = reduced;
    JoltInteractionGraph *graph = [self new];
    graph->_core = core; graph.enabled = YES; graph.onEvent = onEvent;
    graph.sessions = [NSMutableArray new]; graph.pans = [NSMutableArray new]; graph.presses = [NSMutableArray new];
    NSMutableArray<NSNumber *> *bound = [NSMutableArray new];
    for (NSDictionary *binding in list) {
        NSInteger node = [binding[@"node"] integerValue];
        if (node < 0 || node >= core->nodeCount) { [graph dispose]; [NSException raise:NSInvalidArgumentException format:@"Binding node out of range"]; }
        if (![bound containsObject:@(node)]) [bound addObject:@(node)];
    }
    graph->_sinkNodes = calloc(MAX(1, bound.count), sizeof(int));
    NSMutableArray<JoltLiveSpring *> *sinks = [NSMutableArray new];
    for (NSUInteger i = 0; i < bound.count; i++) {
        int node = bound[i].intValue;
        graph->_sinkNodes[i] = node;
        JoltLiveSpring *sink = [JoltLiveSpring create:core->nodes[node].state.position stiffness:100 damping:20 mass:1
                                            restDelta:JOLT_GRAPH_REST_DELTA restSpeed:JOLT_GRAPH_REST_SPEED reduced:YES];
        [sink drive:core->nodes[node].state.position velocity:0 present:NO];
        [sinks addObject:sink];
    }
    graph.sinks = sinks;
    @try {
        for (NSUInteger i = 0; i < list.count; i++) {
            NSDictionary *binding = list[i];
            id map = binding[@"map"];
            NSString *maps = @"[]";
            if ([map isKindOfClass:NSDictionary.class])
                maps = [[NSString alloc] initWithData:[NSJSONSerialization dataWithJSONObject:@[map] options:0 error:nil] encoding:NSUTF8StringEncoding];
            JoltLiveSpring *sink = sinks[[bound indexOfObject:binding[@"node"]]];
            [sink bind:views[i] property:binding[@"property"] mappings:maps];
        }
        for (NSUInteger input = 0; input < inputs.count; input++) [graph attachInput:input view:inputs[input]];
    } @catch (NSException *error) {
        [graph dispose];
        @throw error;
    }
    [JoltLiveSpring observe:graph];
    return graph;
}

- (void)attachInput:(NSUInteger)input view:(UIView *)view {
    if (_core->inputKind[input] == 0) {
        int axis = _core->inputAxis[input];
        NSString *options = [NSString stringWithFormat:@"{\"axis\":%d,\"threshold\":8,\"failOffset\":12,\"pinch\":false,\"rotate\":false,\"tap\":false,\"doubleTap\":false,\"contactEvents\":false,\"minX\":-1e9,\"maxX\":1e9,\"minY\":-1e9,\"maxY\":1e9,\"minScale\":0.25,\"maxScale\":4}", axis == 0 ? 1 : axis == 1 ? 2 : 3];
        JoltGestureSession *session = [JoltGestureSession attach:view scroll:nil x:nil y:nil scale:nil rotation:nil options:options onState:nil];
        JoltGraphPan *pan = [JoltGraphPan new];
        pan.graph = self; pan.input = input; session.driver = pan;
        [self.pans addObject:pan]; [self.sessions addObject:session];
    } else {
        __weak JoltInteractionGraph *weakSelf = self;
        JoltPressInput *press = [JoltPressInput attach:view change:^(NSString *action) {
            JoltInteractionGraph *graph = weakSelf;
            if (!graph || graph.disposed || !graph.enabled) return;
            JoltGraphPress(graph->_core, (int)input, [action isEqualToString:@"down"]);
            [graph changed];
        }];
        [self.presses addObject:press];
    }
}

- (BOOL)live { return !self.disposed && self.enabled; }
- (void)contact:(NSInteger)input down:(BOOL)down { if (self.live) { JoltGraphContact(_core, (int)input, down); [self changed]; } }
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
- (NSInteger)frames { return _core ? (NSInteger)_core->frames : 0; }
- (double)value:(NSInteger)node { return _core && node >= 0 && node < _core->nodeCount ? _core->nodes[node].state.position : 0; }
- (void)setReduced:(BOOL)reduced { if (!self.disposed) { _core->reduced = reduced; [self changed]; } }
- (void)setEnabled:(BOOL)enabled {
    if (self.disposed || _enabled == enabled) return;
    _enabled = enabled;
    if (!enabled) [self cancel];
}
- (void)cancel {
    if (self.disposed) return;
    for (JoltGestureSession *session in self.sessions) [session cancel];
    JoltGraphCancel(_core);
    [self changed];
}
- (void)dispose {
    if (self.disposed) return;
    for (JoltGestureSession *session in self.sessions) [session dispose];
    for (JoltPressInput *press in self.presses) [press dispose];
    self.disposed = YES;
    [JoltLiveSpring unobserve:self];
    for (JoltLiveSpring *sink in self.sinks) [sink dispose];
    [self.sessions removeAllObjects]; [self.presses removeAllObjects]; [self.pans removeAllObjects];
    self.onEvent = nil;
}
- (void)dealloc {
    JoltGraphFree(_core);
    free(_sinkNodes);
}
@end
