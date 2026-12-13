#import <Foundation/Foundation.h>
NS_ASSUME_NONNULL_BEGIN
/** Demo-only: records the app's own screen with ReplayKit to a movie file. */
@interface JoltScreenCapture : NSObject
+ (void)startWithCompletion:(void (^)(NSString *_Nullable error))completion;
+ (void)stopToPath:(NSString *)path completion:(void (^)(NSString *_Nullable error))completion;
@end
NS_ASSUME_NONNULL_END
