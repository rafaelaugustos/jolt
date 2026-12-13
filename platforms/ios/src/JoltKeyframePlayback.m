#import "JoltKeyframePlayback.h"

@implementation JoltKeyframeCurve
+ (instancetype)curveWithValues:(NSArray<NSNumber *> *)values times:(NSArray<NSNumber *> *)times {
    JoltKeyframeCurve *curve = [self new];
    curve->_values = [values copy];
    curve->_times = [times copy];
    return curve;
}
@end

static void (^handler)(NSInteger);

@implementation JoltKeyframePlayback
+ (void)setHandler:(void (^)(NSInteger))next { handler = [next copy]; }

+ (void)addToView:(UIView *)view layer:(CALayer *)layer shadow:(CALayer *)shadow
              key:(NSString *)key keyPath:(NSString *)keyPath curve:(JoltKeyframeCurve *)curve
         duration:(double)duration repeatCount:(float)repeatCount autoreverses:(BOOL)autoreverses
        beginTime:(double)beginTime removedOnCompletion:(BOOL)removedOnCompletion
       completion:(NSInteger)identifier {
    [self addToView:view layer:layer shadow:shadow key:key keyPath:keyPath curve:curve
           duration:duration repeatCount:repeatCount autoreverses:autoreverses
          beginTime:beginTime removedOnCompletion:removedOnCompletion frameRate:0 completion:identifier];
}

+ (void)addToView:(UIView *)view layer:(CALayer *)layer shadow:(CALayer *)shadow
              key:(NSString *)key keyPath:(NSString *)keyPath curve:(JoltKeyframeCurve *)curve
         duration:(double)duration repeatCount:(float)repeatCount autoreverses:(BOOL)autoreverses
        beginTime:(double)beginTime removedOnCompletion:(BOOL)removedOnCompletion
        frameRate:(float)frameRate completion:(NSInteger)identifier {
    CAKeyframeAnimation *animation = [CAKeyframeAnimation animationWithKeyPath:keyPath];
    // iOS 15+. The app must opt in through CADisableMinimumFrameDurationOnPhone.
    if (@available(iOS 15.0, *)) {
        UIScreen *screen = view.window.screen ?: UIScreen.mainScreen;
        float maximum = MIN(120, (float)screen.maximumFramesPerSecond);
        float fixed = MIN(frameRate, maximum);
        animation.preferredFrameRateRange = fixed > 0
            ? CAFrameRateRangeMake(fixed / 2, fixed, fixed)
            : CAFrameRateRangeMake(MIN(80, maximum), maximum, maximum);
    }
    animation.values = curve.values;
    animation.keyTimes = curve.times;
    animation.duration = duration;
    if (repeatCount > 0) {
        animation.autoreverses = autoreverses;
        animation.repeatCount = repeatCount;
    }
    animation.speed = 1;
    animation.timeOffset = 0;
    animation.fillMode = kCAFillModeBackwards;
    animation.removedOnCompletion = removedOnCompletion;

    [CATransaction begin];
    if (identifier >= 0) {
        [CATransaction setCompletionBlock:^{
            if (handler) handler(identifier);
        }];
    }
    animation.beginTime = [layer convertTime:beginTime fromLayer:nil];
    [layer addAnimation:animation forKey:key];
    if (shadow) {
        // Core Animation copies an animation when it is added.
        animation.beginTime = [shadow convertTime:beginTime fromLayer:nil];
        [shadow addAnimation:animation forKey:key];
    }
    [CATransaction commit];
}
@end
