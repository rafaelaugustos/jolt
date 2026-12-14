#import <UIKit/UIKit.h>

NS_ASSUME_NONNULL_BEGIN
/**
 * Runs one compiled interaction on the live spring clock. Pan input comes from
 * JoltGestureSession, pinch and rotate input from the graph's own recognizers, press input from
 * JoltPressInput, values reach views through live bindings, and only declared events cross to
 * JavaScript.
 */
@interface JoltInteractionGraph : NSObject
+ (BOOL)supported;
+ (instancetype)attach:(NSString *)packed inputs:(NSArray<UIView *> *)inputs bindings:(NSString *)bindings
                 views:(NSArray<UIView *> *)views reduced:(BOOL)reduced
               onEvent:(void (^)(NSInteger event, double value))onEvent;
@property(nonatomic, readonly) NSInteger frames;
@property(nonatomic, readonly) NSInteger events;
- (double)value:(NSInteger)node;
- (double)velocity:(NSInteger)node;
/** Move a drag value to `target` with its own spring; a NaN `velocity` keeps the current one. */
- (BOOL)to:(NSInteger)node target:(double)target velocity:(double)velocity animated:(BOOL)animated;
/** The recognizer of one input, for gesture relations. */
- (nullable UIGestureRecognizer *)recognizer:(NSInteger)input;
/** Swap in a program compiled from new parameters, keeping recognizers and their relations. */
- (void)replace:(NSString *)packed bindings:(NSString *)bindings;
- (void)setReduced:(BOOL)reduced;
- (void)setEnabled:(BOOL)enabled;
- (void)cancel;
- (void)dispose;
@end
NS_ASSUME_NONNULL_END
