#import <UIKit/UIKit.h>
NS_ASSUME_NONNULL_BEGIN
@class JoltLiveSpringBinding, JoltImageEffect;
/** Native executors that step on the live spring clock before its nodes apply. */
@protocol JoltFrameObserver <NSObject>
- (BOOL)frame:(double)now seconds:(double)seconds;
@end
@interface JoltLiveSpring : NSObject
+ (void)observe:(id<JoltFrameObserver>)observer;
+ (void)unobserve:(id<JoltFrameObserver>)observer;
+ (void)wake;
/** Shows a value computed elsewhere, such as an interaction executor; never starts the clock. */
- (void)drive:(double)value velocity:(double)velocity present:(BOOL)present;
+ (instancetype)create:(double)initial stiffness:(double)stiffness damping:(double)damping mass:(double)mass
             restDelta:(double)restDelta restSpeed:(double)restSpeed reduced:(BOOL)reduced;
@property(nonatomic, readonly) double position;
@property(nonatomic, readonly) double velocity;
@property(nonatomic, readonly) BOOL moving;
+ (NSUInteger)activeCount;
+ (NSUInteger)nodeCount;
+ (void)sync:(UIView *)view;
- (void)compute:(NSArray<JoltLiveSpring *> *)sources program:(NSString *)program;
- (void)follow:(JoltLiveSpring *)source mappings:(NSString *)mappings;
- (void)updateInput:(NSString *)snapshot;
- (void)setInputs:(NSString *)snapshots rest:(double)rest;
- (void)setSensorInput:(double)value;
- (void)setDataInput:(double)value velocity:(double)velocity;
- (void)setTarget:(double)value;
- (void)holdInput:(double)value velocity:(double)velocity;
- (void)releaseInput:(double)target velocity:(double)velocity;
- (void)setReduced:(BOOL)value;
- (void)setPaused:(BOOL)value;
- (void)rest;
- (JoltLiveSpringBinding *)bind:(UIView *)view property:(NSString *)property mappings:(NSString *)mappings;
- (JoltLiveSpringBinding *)bindImage:(JoltImageEffect *)effect parameter:(NSString *)parameter;
- (void)dispose;
@end
@interface JoltLiveSpringBinding : NSObject
@property(nonatomic, readonly) double value;
- (void)setLayers:(NSString *)inputs;
- (void)cancel;
@end
NS_ASSUME_NONNULL_END
