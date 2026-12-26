#import <React/RCTUIManager.h>
#import <React/RCTViewManager.h>

@interface AcvilaSourceTextManager : RCTViewManager
@end

@implementation AcvilaSourceTextManager

RCT_EXPORT_MODULE(AcvilaSourceText)

- (UIView *)view {
  return [[UIView alloc] init];
}

@end

@interface AcvilaSourceTextRunManager : RCTViewManager
@end

@implementation AcvilaSourceTextRunManager

RCT_EXPORT_MODULE(AcvilaSourceTextRun)

- (UIView *)view {
  return nil;
}

@end
