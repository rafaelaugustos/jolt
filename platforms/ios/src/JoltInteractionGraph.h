#import <UIKit/UIKit.h>

NS_ASSUME_NONNULL_BEGIN
/**
 * Runs one compiled interaction on the live spring clock. Pan input comes from
 * JoltGestureSession, press input from JoltPressInput, values reach views through live
 * bindings, and only declared events cross to JavaScript.
 */
@interface JoltInteractionGraph : NSObject
+ (BOOL)supported;
+ (instancetype)attach:(NSString *)packed inputs:(NSArray<UIView *> *)inputs bindings:(NSString *)bindings
                 views:(NSArray<UIView *> *)views reduced:(BOOL)reduced
               onEvent:(void (^)(NSInteger event, double value))onEvent;
@property(nonatomic, readonly) NSInteger frames;
@property(nonatomic, readonly) NSInteger events;
- (double)value:(NSInteger)node;
- (void)setReduced:(BOOL)reduced;
- (void)setEnabled:(BOOL)enabled;
- (void)cancel;
- (void)dispose;
@end
NS_ASSUME_NONNULL_END
