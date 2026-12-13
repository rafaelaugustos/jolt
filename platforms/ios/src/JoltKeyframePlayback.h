#import <UIKit/UIKit.h>
NS_ASSUME_NONNULL_BEGIN

/** A track's values and key times, converted once and shared by every animation that plays it. */
@interface JoltKeyframeCurve : NSObject
+ (instancetype)curveWithValues:(NSArray<NSNumber *> *)values times:(NSArray<NSNumber *> *)times;
@property(nonatomic, readonly) NSArray<NSNumber *> *values;
@property(nonatomic, readonly) NSArray<NSNumber *> *times;
@end

/**
 * Adds a sampled CAKeyframeAnimation to a view's layers in one call. Completion
 * reaches the handler with the identifier the caller chose, so playback needs no
 * JavaScript block per animation.
 */
@interface JoltKeyframePlayback : NSObject
+ (void)setHandler:(nullable void (^)(NSInteger identifier))handler;
+ (void)addToView:(UIView *)view layer:(CALayer *)layer shadow:(nullable CALayer *)shadow
              key:(NSString *)key keyPath:(NSString *)keyPath curve:(JoltKeyframeCurve *)curve
         duration:(double)duration repeatCount:(float)repeatCount autoreverses:(BOOL)autoreverses
        beginTime:(double)beginTime removedOnCompletion:(BOOL)removedOnCompletion
       completion:(NSInteger)identifier;
/** Same playback asking for one fixed rate in Hz; 0 asks for the screen's maximum. */
+ (void)addToView:(UIView *)view layer:(CALayer *)layer shadow:(nullable CALayer *)shadow
              key:(NSString *)key keyPath:(NSString *)keyPath curve:(JoltKeyframeCurve *)curve
         duration:(double)duration repeatCount:(float)repeatCount autoreverses:(BOOL)autoreverses
        beginTime:(double)beginTime removedOnCompletion:(BOOL)removedOnCompletion
        frameRate:(float)frameRate completion:(NSInteger)identifier;
@end
NS_ASSUME_NONNULL_END
