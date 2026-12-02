#import <UIKit/UIKit.h>
#import "JoltLiveSpring.h"
NS_ASSUME_NONNULL_BEGIN
@interface JoltScrollHeader : NSObject
+ (instancetype)attach:(UIScrollView *)list node:(JoltLiveSpring *)node header:(UIView *)header title:(UIView *)title toolbarTitle:(UIView *)toolbarTitle toolbar:(UIView *)toolbar diagnostic:(nullable UILabel *)diagnostic options:(NSString *)options onState:(void (^)(void))onState;
- (void)setRows:(NSArray<UIView *> *)rows;
+ (NSInteger)activeCount;
- (void)configure:(NSString *)options;
- (NSString *)snapshot;
- (void)scroll:(double)offset animated:(BOOL)animated;
- (void)setEnabled:(BOOL)enabled;
- (void)setRefreshing:(BOOL)refreshing;
- (void)setIndicatorVisible:(BOOL)visible color:(NSUInteger)color background:(NSUInteger)background;
- (void)dispose;
@end
NS_ASSUME_NONNULL_END
