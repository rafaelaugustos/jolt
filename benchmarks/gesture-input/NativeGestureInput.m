#import "NativeGestureInput.h"
#import <UIKit/UIKit.h>

// XCTest has no public API for a moving, rotating two-pointer path. These private
// test-runner interfaces are discovered dynamically and never linked into Jolt.
@interface NSObject (JoltTestInput)
- (instancetype)initForTouchAtPoint:(CGPoint)point offset:(double)offset;
- (instancetype)initForMouseEventsAtLocation:(CGPoint)point;
- (void)moveMouseToPoint:(CGPoint)point atOffset:(double)offset duration:(double)duration;
- (void)moveToPoint:(CGPoint)point atOffset:(double)offset;
- (void)liftUpAtOffset:(double)offset;
- (instancetype)initWithName:(NSString *)name interfaceOrientation:(NSInteger)orientation;
- (void)addPointerEventPath:(id)path;
- (BOOL)synthesizeWithError:(NSError **)error;
@end

NSString *JoltScrollContact(CGPoint start, CGPoint delta, CGPoint reverse, double hold) {
    Class paths=NSClassFromString(@"XCPointerEventPath"), records=NSClassFromString(@"XCSynthesizedEventRecord");
    if(!paths || !records)return @"XCTest pointer-path interfaces are unavailable";
    id path=[[paths alloc]initForTouchAtPoint:start offset:0];
    [path moveToPoint:start atOffset:hold];
    for(int i=1;i<=40;i++)[path moveToPoint:CGPointMake(start.x+delta.x*i/40,start.y+delta.y*i/40) atOffset:hold+i*.025];
    if(reverse.x || reverse.y)for(int i=1;i<=40;i++)[path moveToPoint:CGPointMake(start.x+delta.x+reverse.x*i/40,start.y+delta.y+reverse.y*i/40) atOffset:hold+1+i*.025];
    [path liftUpAtOffset:hold+((reverse.x || reverse.y)?2.25:1.25)];
    id record=[[records alloc]initWithName:@"Jolt continuous scroll contact" interfaceOrientation:UIInterfaceOrientationPortrait];
    [record addPointerEventPath:path];NSError *error=nil;
    return [record synthesizeWithError:&error]?nil:error.localizedDescription?:@"XCTest event synthesis failed";
}

NSString *JoltFlick(CGPoint start, CGPoint delta) {
    Class paths=NSClassFromString(@"XCPointerEventPath"), records=NSClassFromString(@"XCSynthesizedEventRecord");
    if(!paths || !records)return @"XCTest pointer-path interfaces are unavailable";
    id path=[[paths alloc]initForTouchAtPoint:start offset:0];
    double length=hypot(delta.x,delta.y), ux=length?delta.x/length:0, uy=length?delta.y/length:0;
    [path moveToPoint:CGPointMake(start.x+ux*12,start.y+uy*12) atOffset:.15];
    for(int i=1;i<=8;i++)[path moveToPoint:CGPointMake(start.x+ux*12+(delta.x-ux*12)*i/8,start.y+uy*12+(delta.y-uy*12)*i/8) atOffset:.15+i*.012];
    [path liftUpAtOffset:.251];
    id record=[[records alloc]initWithName:@"Jolt flick" interfaceOrientation:UIInterfaceOrientationPortrait];
    [record addPointerEventPath:path];NSError *error=nil;
    return [record synthesizeWithError:&error]?nil:error.localizedDescription?:@"XCTest event synthesis failed";
}

// Hold at real viewport edges while native autoscroll recycles rows, then reverse.
NSString *JoltReorderContact(CGPoint start, CGPoint end, CGPoint reverse, double dwell, double reverseDwell) {
    Class paths=NSClassFromString(@"XCPointerEventPath"), records=NSClassFromString(@"XCSynthesizedEventRecord");
    if(!paths || !records)return @"XCTest pointer-path interfaces are unavailable";
    id path=[[paths alloc]initForTouchAtPoint:start offset:0];
    [path moveToPoint:start atOffset:.6];
    for(int i=1;i<=40;i++)[path moveToPoint:CGPointMake(start.x+(end.x-start.x)*i/40,start.y+(end.y-start.y)*i/40) atOffset:.6+i*.025];
    [path moveToPoint:end atOffset:1.6+dwell];
    if(reverseDwell>0) {
        for(int i=1;i<=40;i++)[path moveToPoint:CGPointMake(end.x+(reverse.x-end.x)*i/40,end.y+(reverse.y-end.y)*i/40) atOffset:1.6+dwell+i*.025];
        [path moveToPoint:reverse atOffset:2.6+dwell+reverseDwell];
    }
    [path liftUpAtOffset:(reverseDwell>0?2.85+dwell+reverseDwell:1.85+dwell)];
    id record=[[records alloc]initWithName:@"Jolt recycled reorder edges" interfaceOrientation:UIInterfaceOrientationPortrait];
    [record addPointerEventPath:path];NSError *error=nil;
    return [record synthesizeWithError:&error]?nil:error.localizedDescription?:@"XCTest event synthesis failed";
}

// A paused UIViewPropertyAnimator never satisfies XCTest's animation-idle wait.
// Deliver an ordinary OS tap without that wait; the app still handles the touch.
NSString *JoltNativeTap(CGPoint point) {
    Class paths=NSClassFromString(@"XCPointerEventPath"), records=NSClassFromString(@"XCSynthesizedEventRecord");
    if(!paths || !records)return @"XCTest pointer-path interfaces are unavailable";
    id path=[[paths alloc]initForTouchAtPoint:point offset:0];[path liftUpAtOffset:.06];
    id record=[[records alloc]initWithName:@"Jolt native tap" interfaceOrientation:UIInterfaceOrientationPortrait];
    [record addPointerEventPath:path];
    NSError *error=nil;return [record synthesizeWithError:&error]?nil:error.localizedDescription?:@"XCTest event synthesis failed";
}

// Two hardware contact paths in one record, without XCTest's idle wait between
// taps. VoiceOver interprets the gesture; this never invokes an app action.
NSString *JoltReaderDoubleTap(CGPoint point) {
    Class paths=NSClassFromString(@"XCPointerEventPath"), records=NSClassFromString(@"XCSynthesizedEventRecord");
    if(!paths || !records)return @"XCTest pointer-path interfaces are unavailable";
    id record=[[records alloc]initWithName:@"Jolt VoiceOver double tap" interfaceOrientation:UIInterfaceOrientationPortrait];
    for(int i=0;i<2;i++) {
        id path=[[paths alloc]initForTouchAtPoint:point offset:i*.16];
        [path liftUpAtOffset:i*.16+.06];[record addPointerEventPath:path];
    }
    NSError *error=nil;return [record synthesizeWithError:&error]?nil:error.localizedDescription?:@"XCTest event synthesis failed";
}

// VoiceOver's three-finger scroll, through real OS contact paths. No app scroll
// or accessibility-focus action is called by this test helper.
NSString *JoltReaderScroll(CGPoint start, CGFloat distance) {
    Class paths=NSClassFromString(@"XCPointerEventPath"), records=NSClassFromString(@"XCSynthesizedEventRecord");
    if(!paths || !records)return @"XCTest pointer-path interfaces are unavailable";
    id record=[[records alloc]initWithName:@"Jolt VoiceOver three-finger scroll" interfaceOrientation:UIInterfaceOrientationPortrait];
    for(int finger=0;finger<3;finger++) {
        CGPoint point=CGPointMake(start.x+finger*35,start.y);
        id path=[[paths alloc]initForTouchAtPoint:point offset:0];
        for(int i=1;i<=20;i++)[path moveToPoint:CGPointMake(point.x,point.y+distance*i/20) atOffset:.1+i*.025];
        [path liftUpAtOffset:.8];[record addPointerEventPath:path];
    }
    NSError *error=nil;return [record synthesizeWithError:&error]?nil:error.localizedDescription?:@"XCTest event synthesis failed";
}

// Leave immediately after a moving vertical release, without XCTest waiting for
// the list's deceleration to settle before delivering the back-button tap.
NSString *JoltScrollAndLeave(CGPoint start, CGFloat distance, CGPoint back) {
    Class paths=NSClassFromString(@"XCPointerEventPath"), records=NSClassFromString(@"XCSynthesizedEventRecord");
    if(!paths || !records)return @"XCTest pointer-path interfaces are unavailable";
    id swipe=[[paths alloc]initForTouchAtPoint:start offset:0];
    for(int i=1;i<=8;i++)
        [swipe moveToPoint:CGPointMake(start.x,start.y-distance*i/8) atOffset:i*.02];
    [swipe liftUpAtOffset:.165];
    id tap=[[paths alloc]initForTouchAtPoint:back offset:.22];[tap liftUpAtOffset:.28];
    id record=[[records alloc]initWithName:@"Jolt scroll fling and leave" interfaceOrientation:UIInterfaceOrientationPortrait];
    [record addPointerEventPath:swipe];[record addPointerEventPath:tap];
    NSError *error=nil;return [record synthesizeWithError:&error]?nil:error.localizedDescription?:@"XCTest event synthesis failed";
}

NSString *JoltPhotoInterrupt(CGPoint center) {
    Class paths=NSClassFromString(@"XCPointerEventPath"), records=NSClassFromString(@"XCSynthesizedEventRecord");
    if(!paths || !records)return @"XCTest pointer-path interfaces are unavailable";
    id first=[[paths alloc]initForTouchAtPoint:center offset:0];[first liftUpAtOffset:.04];
    id second=[[paths alloc]initForTouchAtPoint:center offset:.10];[second liftUpAtOffset:.14];
    id pan=[[paths alloc]initForTouchAtPoint:center offset:.19];
    for(int i=1;i<=12;i++)[pan moveToPoint:CGPointMake(center.x-i*3,center.y+i) atOffset:.19+i*.02];
    [pan liftUpAtOffset:.65];
    id record=[[records alloc]initWithName:@"Jolt photo double tap interrupted by pan" interfaceOrientation:UIInterfaceOrientationPortrait];
    [record addPointerEventPath:first];[record addPointerEventPath:second];[record addPointerEventPath:pan];
    NSError *error=nil;return [record synthesizeWithError:&error]?nil:error.localizedDescription?:@"XCTest event synthesis failed";
}

// Public XCTest drag helpers decelerate before lifting. This OS path keeps moving
// until release, so the navigation test actually exercises velocity projection.
NSString *JoltNavigationFlick(CGPoint start, CGFloat distance) {
    Class pathClass = NSClassFromString(@"XCPointerEventPath"), recordClass = NSClassFromString(@"XCSynthesizedEventRecord");
    if (!pathClass || !recordClass) return @"XCTest pointer-path interfaces are unavailable";
    id path = [[pathClass alloc] initForTouchAtPoint:start offset:0];
    // Establish edge recognition before accelerating; the last part tests release
    // velocity, independently of UIKit's initial edge-intent threshold.
    [path moveToPoint:CGPointMake(start.x + 12, start.y) atOffset:.2];
    [path moveToPoint:CGPointMake(start.x + 24, start.y) atOffset:.35];
    for (int i = 1; i <= 8; i++)
        [path moveToPoint:CGPointMake(start.x + 24 + (distance - 24) * i / 8, start.y) atOffset:.35 + i * .012];
    [path liftUpAtOffset:.451];
    id record = [[recordClass alloc] initWithName:@"Jolt navigation edge flick" interfaceOrientation:UIInterfaceOrientationPortrait];
    [record addPointerEventPath:path];
    NSError *error = nil;
    return [record synthesizeWithError:&error] ? nil : error.localizedDescription ?: @"XCTest event synthesis failed";
}

// Keep actual OS contact down while the test rotates or activates the Home screen.
NSString *JoltNavigationHold(CGPoint start, CGFloat distance, NSInteger orientation) {
    Class paths=NSClassFromString(@"XCPointerEventPath"), records=NSClassFromString(@"XCSynthesizedEventRecord");
    if(!paths || !records)return @"XCTest pointer-path interfaces are unavailable";
    id path=[[paths alloc]initForTouchAtPoint:start offset:0];
    for(int i=1;i<=20;i++)[path moveToPoint:CGPointMake(start.x+distance*i/20,start.y) atOffset:i*.04];
    [path moveToPoint:CGPointMake(start.x+distance,start.y) atOffset:3.0];
    [path liftUpAtOffset:3.1];
    id record=[[records alloc]initWithName:@"Jolt held edge return" interfaceOrientation:orientation];
    [record addPointerEventPath:path];
    NSError *error=nil;return [record synthesizeWithError:&error]?nil:error.localizedDescription?:@"XCTest event synthesis failed";
}

// Vertical native contact held while UIKit receives a real lifecycle interruption.
NSString *JoltModalHold(CGPoint start, CGFloat distance, NSInteger orientation) {
    Class paths=NSClassFromString(@"XCPointerEventPath"), records=NSClassFromString(@"XCSynthesizedEventRecord");
    if(!paths || !records)return @"XCTest pointer-path interfaces are unavailable";
    id path=[[paths alloc]initForTouchAtPoint:start offset:0];
    for(int i=1;i<=20;i++)[path moveToPoint:CGPointMake(start.x,start.y+distance*i/20) atOffset:i*.04];
    [path moveToPoint:CGPointMake(start.x,start.y+distance) atOffset:3.0];
    [path liftUpAtOffset:3.1];
    id record=[[records alloc]initWithName:@"Jolt held modal dismissal" interfaceOrientation:orientation];
    [record addPointerEventPath:path];
    NSError *error=nil;return [record synthesizeWithError:&error]?nil:error.localizedDescription?:@"XCTest event synthesis failed";
}

NSString *JoltGestureTrace(CGPoint center) {
    Class pathClass = NSClassFromString(@"XCPointerEventPath"), recordClass = NSClassFromString(@"XCSynthesizedEventRecord");
    if (!pathClass || !recordClass) return @"XCTest pointer-path interfaces are unavailable";
    id first = [[pathClass alloc] initForTouchAtPoint:CGPointMake(center.x - 40, center.y) offset:0];
    CGPoint p = CGPointMake(center.x - 24, center.y - 8);
    [first moveToPoint:p atOffset:.3];
    id second = [[pathClass alloc] initForTouchAtPoint:CGPointMake(p.x + 80, p.y) offset:.4];
    CGPoint a = p, b = CGPointMake(p.x + 80, p.y);
    for (int index = 1; index <= 30; index++) {
        double t = index / 30.0, angle = t * M_PI / 6, radius = 40 * (1 + .5 * t);
        CGPoint c = CGPointMake(p.x + 40 + 32 * t, p.y - 20 * t);
        a = CGPointMake(c.x - cos(angle) * radius, c.y - sin(angle) * radius);
        b = CGPointMake(c.x + cos(angle) * radius, c.y + sin(angle) * radius);
        [first moveToPoint:a atOffset:.4 + t]; [second moveToPoint:b atOffset:.4 + t];
    }
    [second liftUpAtOffset:1.45];
    [first moveToPoint:CGPointMake(a.x + 16, a.y + 8) atOffset:1.8];
    [first liftUpAtOffset:1.85];
    id record = [[recordClass alloc] initWithName:@"Jolt simultaneous pan pinch rotation" interfaceOrientation:UIInterfaceOrientationPortrait];
    [record addPointerEventPath:first]; [record addPointerEventPath:second];
    if (![record respondsToSelector:@selector(synthesizeWithError:)]) return @"XCTest event synthesis is unavailable";
    NSError *error = nil;
    return [record synthesizeWithError:&error] ? nil : error.localizedDescription ?: @"XCTest event synthesis failed";
}

// A fast release followed by a stationary contact before the spring can settle.
NSString *JoltSheetInterrupt(CGPoint handle) {
    Class pathClass = NSClassFromString(@"XCPointerEventPath"), recordClass = NSClassFromString(@"XCSynthesizedEventRecord");
    if (!pathClass || !recordClass) return @"XCTest pointer-path interfaces are unavailable";
    id first = [[pathClass alloc] initForTouchAtPoint:handle offset:0];
    for (int i = 1; i <= 6; i++)
        [first moveToPoint:CGPointMake(handle.x, handle.y - i * 16) atOffset:i * .02];
    [first liftUpAtOffset:.13];
    id second = [[pathClass alloc] initForTouchAtPoint:handle offset:.17];
    [second liftUpAtOffset:.75];
    id record = [[recordClass alloc] initWithName:@"Jolt sheet fling interrupted by stationary touch" interfaceOrientation:UIInterfaceOrientationPortrait];
    [record addPointerEventPath:first]; [record addPointerEventPath:second];
    NSError *error = nil;
    return [record synthesizeWithError:&error] ? nil : error.localizedDescription ?: @"XCTest event synthesis failed";
}

// Test-runner-only continuous mouse path. It delivers OS pointer input, never
// application callbacks. Useful when separate hover() calls reset the simulator
// cursor between commands. No private API is shipped in the library or demo.
NSString *JoltPointerTrace(CGRect region) {
    Class paths=NSClassFromString(@"XCPointerEventPath"), records=NSClassFromString(@"XCSynthesizedEventRecord");
    if(!paths || !records) return @"XCTest mouse paths unavailable";
    if(![paths instancesRespondToSelector:@selector(initForMouseEventsAtLocation:)]) return @"XCTest mouse path constructor unavailable";
    CGPoint start=CGPointMake(CGRectGetMinX(region)-20,CGRectGetMidY(region));
    id path=[[paths alloc]initForMouseEventsAtLocation:start];
    for(int i=1;i<=20;i++){
        double t=i/20.0;
        [path moveMouseToPoint:CGPointMake(CGRectGetMinX(region)+region.size.width*(.1+.8*t),CGRectGetMinY(region)+region.size.height*(.5+.3*sin(t*M_PI*4))) atOffset:.1+(i-1)*.2 duration:.1];
    }
    [path moveMouseToPoint:CGPointMake(CGRectGetMaxX(region)+20,CGRectGetMidY(region)) atOffset:4.5 duration:.3];
    id record=[[records alloc]initWithName:@"Jolt continuous mouse hover" interfaceOrientation:UIInterfaceOrientationPortrait];
    [record addPointerEventPath:path];
    NSError *error=nil;return [record synthesizeWithError:&error]?nil:error.localizedDescription?:@"XCTest mouse synthesis failed";
}

// One contact through the given points at a fixed interval, holding still before
// moving and before lifting. Every point is delivered as a real OS touch sample.
NSString *JoltPointerPath(NSArray<NSValue *> *points, double interval, double hold) {
    Class pathClass = NSClassFromString(@"XCPointerEventPath"), recordClass = NSClassFromString(@"XCSynthesizedEventRecord");
    if (!pathClass || !recordClass) return @"XCTest pointer-path interfaces are unavailable";
    if (points.count < 2) return @"A pointer path needs two points";
    CGPoint first = points.firstObject.CGPointValue;
    id path = [[pathClass alloc] initForTouchAtPoint:first offset:0];
    double offset = hold;
    [path moveToPoint:first atOffset:offset];
    for (NSUInteger i = 1; i < points.count; i++) {
        offset += interval;
        [path moveToPoint:points[i].CGPointValue atOffset:offset];
    }
    offset += hold;
    [path moveToPoint:points.lastObject.CGPointValue atOffset:offset];
    [path liftUpAtOffset:offset + .02];
    id record = [[recordClass alloc] initWithName:@"Jolt sampled pointer path" interfaceOrientation:UIInterfaceOrientationPortrait];
    [record addPointerEventPath:path];
    NSError *error = nil;
    return [record synthesizeWithError:&error] ? nil : error.localizedDescription ?: @"XCTest event synthesis failed";
}

NSString *JoltPinchTurn(CGPoint center, CGFloat radius, CGFloat scale, CGFloat degrees, double duration) {
    Class pathClass = NSClassFromString(@"XCPointerEventPath"), recordClass = NSClassFromString(@"XCSynthesizedEventRecord");
    if (!pathClass || !recordClass) return @"XCTest pointer-path interfaces are unavailable";
    id first = [[pathClass alloc] initForTouchAtPoint:CGPointMake(center.x - radius, center.y) offset:0];
    id second = [[pathClass alloc] initForTouchAtPoint:CGPointMake(center.x + radius, center.y) offset:0];
    for (int index = 1; index <= 40; index++) {
        double t = index / 40.0, angle = t * degrees * M_PI / 180, r = radius * (1 + (scale - 1) * t);
        double at = .1 + t * duration;
        [first moveToPoint:CGPointMake(center.x - cos(angle) * r, center.y - sin(angle) * r) atOffset:at];
        [second moveToPoint:CGPointMake(center.x + cos(angle) * r, center.y + sin(angle) * r) atOffset:at];
    }
    [first liftUpAtOffset:.1 + duration + .3];
    [second liftUpAtOffset:.1 + duration + .3];
    id record = [[recordClass alloc] initWithName:@"Jolt pinch and turn" interfaceOrientation:UIInterfaceOrientationPortrait];
    [record addPointerEventPath:first]; [record addPointerEventPath:second];
    NSError *error = nil;
    return [record synthesizeWithError:&error] ? nil : error.localizedDescription ?: @"XCTest event synthesis failed";
}
