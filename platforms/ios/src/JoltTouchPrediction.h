#import <UIKit/UIKit.h>
NS_ASSUME_NONNULL_BEGIN
/**
 * Watches a view's first touch without taking part in recognition. Keeps how far
 * UIKit predicts that touch ahead of its real position, in window points.
 */
@interface JoltTouchPrediction : UIGestureRecognizer
+ (instancetype)attachToView:(UIView *)view;
@property(nonatomic, readonly) CGFloat offsetX;
@property(nonatomic, readonly) CGFloat offsetY;
- (void)detach;
@end
NS_ASSUME_NONNULL_END
