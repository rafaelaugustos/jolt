#import "JoltScreenCapture.h"
#import <ReplayKit/ReplayKit.h>

@implementation JoltScreenCapture
+ (void)startWithCompletion:(void (^)(NSString *))completion {
    RPScreenRecorder *recorder = RPScreenRecorder.sharedRecorder;
    recorder.microphoneEnabled = NO;
    [recorder startRecordingWithHandler:^(NSError *error) {
        dispatch_async(dispatch_get_main_queue(), ^{ completion(error.localizedDescription); });
    }];
}
+ (void)stopToPath:(NSString *)path completion:(void (^)(NSString *))completion {
    NSURL *url = [NSURL fileURLWithPath:path];
    NSString *name = [NSUUID.UUID.UUIDString stringByAppendingPathExtension:path.pathExtension];
    NSURL *scratch = [NSURL fileURLWithPath:[NSTemporaryDirectory() stringByAppendingPathComponent:name]];
    [RPScreenRecorder.sharedRecorder stopRecordingWithOutputURL:scratch completionHandler:^(NSError *error) {
        NSError *moved = error;
        if (!moved) {
            [NSFileManager.defaultManager removeItemAtURL:url error:nil];
            [NSFileManager.defaultManager moveItemAtURL:scratch toURL:url error:&moved];
        }
        dispatch_async(dispatch_get_main_queue(), ^{ completion(moved.localizedDescription); });
    }];
}
@end
