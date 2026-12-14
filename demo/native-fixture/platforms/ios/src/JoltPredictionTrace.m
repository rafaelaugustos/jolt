#import "JoltPredictionTrace.h"
#import <UIKit/UIGestureRecognizerSubclass.h>

@interface JoltTraceObserver : UIGestureRecognizer
@property(nonatomic, copy) void (^sample)(UITouch *touch, UIEvent *event, NSInteger phase);
@end

@implementation JoltTraceObserver {
    __weak UITouch *_touch;
}
- (BOOL)canPreventGestureRecognizer:(UIGestureRecognizer *)other { return NO; }
- (BOOL)canBePreventedByGestureRecognizer:(UIGestureRecognizer *)other { return NO; }
- (void)touchesBegan:(NSSet<UITouch *> *)touches withEvent:(UIEvent *)event {
    if (_touch) return;
    _touch = touches.anyObject;
    self.sample(_touch, event, 0);
}
- (void)touchesMoved:(NSSet<UITouch *> *)touches withEvent:(UIEvent *)event {
    if (_touch && [touches containsObject:_touch]) self.sample(_touch, event, 1);
}
- (void)finish:(NSSet<UITouch *> *)touches event:(UIEvent *)event {
    if (!_touch || ![touches containsObject:_touch]) return;
    self.sample(_touch, event, 2);
    _touch = nil;
    self.state = UIGestureRecognizerStateFailed;
}
- (void)touchesEnded:(NSSet<UITouch *> *)touches withEvent:(UIEvent *)event { [self finish:touches event:event]; }
- (void)touchesCancelled:(NSSet<UITouch *> *)touches withEvent:(UIEvent *)event { [self finish:touches event:event]; }
- (void)reset {
    [super reset];
    _touch = nil;
}
@end

@interface JoltPredictionTrace ()
@property(nonatomic, weak) UIView *card;
@property(nonatomic) JoltTraceObserver *observer;
@property(nonatomic) CADisplayLink *link;
@property(nonatomic) NSMutableArray<NSArray<NSNumber *> *> *touches;
@property(nonatomic) NSMutableArray<NSArray<NSNumber *> *> *frames;
@end

@implementation JoltPredictionTrace
+ (instancetype)startView:(UIView *)card {
    JoltPredictionTrace *trace = [self new];
    trace.card = card;
    trace.touches = [NSMutableArray arrayWithCapacity:4096];
    trace.frames = [NSMutableArray arrayWithCapacity:4096];
    __weak JoltPredictionTrace *weak = trace;
    trace.observer = [[JoltTraceObserver alloc] initWithTarget:nil action:nil];
    trace.observer.cancelsTouchesInView = NO;
    trace.observer.delaysTouchesBegan = NO;
    trace.observer.delaysTouchesEnded = NO;
    trace.observer.sample = ^(UITouch *touch, UIEvent *event, NSInteger phase) {
        [weak record:touch event:event phase:phase];
    };
    [card.window addGestureRecognizer:trace.observer];
    trace.link = [CADisplayLink displayLinkWithTarget:trace selector:@selector(frame:)];
    if (@available(iOS 15.0, *)) {
        float maximum = (float)(card.window.screen ?: UIScreen.mainScreen).maximumFramesPerSecond;
        trace.link.preferredFrameRateRange = CAFrameRateRangeMake(maximum, maximum, maximum);
    }
    [trace.link addToRunLoop:NSRunLoop.mainRunLoop forMode:NSRunLoopCommonModes];
    return trace;
}
- (NSInteger)touchCount { return self.touches.count; }
- (NSInteger)frameCount { return self.frames.count; }
- (void)record:(UITouch *)touch event:(UIEvent *)event phase:(NSInteger)phase {
    UITouch *predicted = [event predictedTouchesForTouch:touch].lastObject;
    CGPoint ahead = predicted ? [predicted locationInView:nil] : CGPointMake(NAN, NAN);
    NSArray<UITouch *> *samples = phase == 1 ? [event coalescedTouchesForTouch:touch] : nil;
    if (!samples.count) samples = @[touch];
    for (UITouch *sample in samples) {
        CGPoint point = [sample locationInView:nil];
        BOOL last = sample == samples.lastObject;
        [self.touches addObject:@[
            @(sample.timestamp), @(point.x), @(point.y), @(phase),
            last && isfinite(ahead.x) ? @(ahead.x) : (id)NSNull.null,
            last && isfinite(ahead.y) ? @(ahead.y) : (id)NSNull.null,
            @(CACurrentMediaTime())
        ]];
    }
}
- (void)frame:(CADisplayLink *)link {
    CALayer *layer = self.card.layer.presentationLayer ?: self.card.layer;
    [self.frames addObject:@[
        @(link.timestamp), @(link.targetTimestamp),
        @([[layer valueForKeyPath:@"transform.translation.x"] doubleValue]),
        @([[layer valueForKeyPath:@"transform.translation.y"] doubleValue]),
        @(CACurrentMediaTime())
    ]];
}
- (NSString *)stop {
    [self.link invalidate];
    self.link = nil;
    [self.observer.view removeGestureRecognizer:self.observer];
    UIScreen *screen = self.card.window.screen ?: UIScreen.mainScreen;
    NSDictionary *result = @{
        @"touches": self.touches,
        @"frames": self.frames,
        @"maximumFramesPerSecond": @(screen.maximumFramesPerSecond),
        @"scale": @(screen.scale)
    };
    NSData *data = [NSJSONSerialization dataWithJSONObject:result options:0 error:nil];
    return [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
}
@end
