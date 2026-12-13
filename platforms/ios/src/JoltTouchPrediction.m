#import "JoltTouchPrediction.h"
#import <UIKit/UIGestureRecognizerSubclass.h>

@implementation JoltTouchPrediction {
    __weak UITouch *_touch;
    NSInteger _contacts;
}
+ (instancetype)attachToView:(UIView *)view {
    JoltTouchPrediction *prediction = [[self alloc] initWithTarget:nil action:nil];
    prediction.cancelsTouchesInView = NO;
    prediction.delaysTouchesBegan = NO;
    prediction.delaysTouchesEnded = NO;
    [view addGestureRecognizer:prediction];
    return prediction;
}
- (void)detach {
    [self.view removeGestureRecognizer:self];
    [self clear];
}
- (void)clear {
    _touch = nil;
    _offsetX = 0;
    _offsetY = 0;
}
- (BOOL)canPreventGestureRecognizer:(UIGestureRecognizer *)other { return NO; }
- (BOOL)canBePreventedByGestureRecognizer:(UIGestureRecognizer *)other { return NO; }
- (void)touchesBegan:(NSSet<UITouch *> *)touches withEvent:(UIEvent *)event {
    _contacts += touches.count;
    if (!_touch) _touch = touches.anyObject;
}
- (void)touchesMoved:(NSSet<UITouch *> *)touches withEvent:(UIEvent *)event {
    UITouch *touch = _touch;
    if (!touch || ![touches containsObject:touch]) return;
    UITouch *predicted = [event predictedTouchesForTouch:touch].lastObject;
    if (!predicted) {
        _offsetX = 0;
        _offsetY = 0;
        return;
    }
    CGPoint real = [touch locationInView:nil], ahead = [predicted locationInView:nil];
    _offsetX = ahead.x - real.x;
    _offsetY = ahead.y - real.y;
}
- (void)end:(NSSet<UITouch *> *)touches {
    if (_touch && [touches containsObject:_touch]) [self clear];
    _contacts -= touches.count;
    if (_contacts <= 0) {
        _contacts = 0;
        self.state = UIGestureRecognizerStateFailed;
    }
}
- (void)touchesEnded:(NSSet<UITouch *> *)touches withEvent:(UIEvent *)event { [self end:touches]; }
- (void)touchesCancelled:(NSSet<UITouch *> *)touches withEvent:(UIEvent *)event { [self end:touches]; }
- (void)reset {
    [super reset];
    _contacts = 0;
    [self clear];
}
@end
