#import <UIKit/UIKit.h>
#import "JoltLiveSpring.h"

NS_ASSUME_NONNULL_BEGIN
/** Receives the pan natively instead of moving the four live values; used by interaction graphs. */
@protocol JoltGestureDriver <NSObject>
/** The centroid of the contact in the surface's own coordinates, before contact and every movement. */
- (void)gestureLocatedX:(double)x y:(double)y;
- (void)gestureContact:(BOOL)down cancelled:(BOOL)cancelled;
- (void)gestureBegan;
- (void)gestureMovedX:(double)dx y:(double)dy velocityX:(double)velocityX velocityY:(double)velocityY;
- (void)gestureEndedVelocityX:(double)velocityX velocityY:(double)velocityY cancelled:(BOOL)cancelled;
@end
@interface JoltGestureSession : NSObject
@property(nonatomic, weak, nullable) id<JoltGestureDriver> driver;
@property(nonatomic, readonly) BOOL active;
- (nullable UIGestureRecognizer *)recognizer:(NSString *)kind;
+ (BOOL)supportsContactEvents;
+ (BOOL)supportsScrollAdapters;
// Development-only semantic input. Requires the isolated "replay" option.
+ (BOOL)supportsScrollReplay;
+ (BOOL)hasSession:(UIView *)surface;
- (void)replayScroll:(NSInteger)phase delta:(double)delta velocity:(double)velocity;
- (void)replayScrollOffset:(double)offset;
+ (instancetype)attach:(UIView *)surface scroll:(nullable UIScrollView *)scroll
                     x:(nullable JoltLiveSpring *)x y:(nullable JoltLiveSpring *)y scale:(nullable JoltLiveSpring *)scale rotation:(nullable JoltLiveSpring *)rotation
               options:(NSString *)options onState:(nullable void (^)(NSInteger, double, double))onState;
- (void)cancel;
- (void)refreshScrollDelegate;
- (void)setEnabled:(BOOL)enabled;
- (void)settleX:(double)x y:(double)y scale:(double)scale rotation:(double)rotation animated:(BOOL)animated;
- (void)updateLeft:(double)left right:(double)right top:(double)top bottom:(double)bottom;
- (void)dispose;
@end
NS_ASSUME_NONNULL_END
