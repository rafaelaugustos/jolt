#import <UIKit/UIKit.h>
NS_ASSUME_NONNULL_BEGIN
/**
 * Demo-only measurement. Records every real touch sample of the card's window with its
 * timestamp, and the card's presented translation on every display frame.
 */
@interface JoltPredictionTrace : NSObject
+ (instancetype)startView:(UIView *)card;
@property(nonatomic, readonly) NSInteger touchCount;
@property(nonatomic, readonly) NSInteger frameCount;
/** Ends the recording and returns it as JSON. */
- (NSString *)stop;
@end
NS_ASSUME_NONNULL_END
