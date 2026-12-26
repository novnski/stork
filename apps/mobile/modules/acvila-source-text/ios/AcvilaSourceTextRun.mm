#import "AcvilaSourceTextRun.h"
#import <React/RCTFabricComponentsPlugins.h>
#import "AcvilaSourceTextRunComponentDescriptor.h"
#import <react/renderer/components/AcvilaSourceTextSpec/Props.h>
#import <react/renderer/components/AcvilaSourceTextSpec/RCTComponentViewHelpers.h>

using namespace facebook::react;

@interface AcvilaSourceTextRun () <RCTAcvilaSourceTextRunViewProtocol>

@end

@implementation AcvilaSourceTextRun {
  NSString *_text;
}

+ (ComponentDescriptorProvider)componentDescriptorProvider {
  return concreteComponentDescriptorProvider<
      AcvilaSourceTextRunComponentDescriptor>();
}

- (instancetype)initWithFrame:(CGRect)frame {
  if (self = [super initWithFrame:frame]) {
    static const auto defaultProps =
        std::make_shared<const AcvilaSourceTextRunProps>();
    _props = defaultProps;
  }
  return self;
}

- (void)updateProps:(Props::Shared const &)props
           oldProps:(Props::Shared const &)oldProps {
  const auto &oldViewProps =
      *std::static_pointer_cast<AcvilaSourceTextRunProps const>(_props);
  const auto &newViewProps =
      *std::static_pointer_cast<AcvilaSourceTextRunProps const>(props);

  if (newViewProps.text != oldViewProps.text) {
    NSString *text = [NSString stringWithUTF8String:newViewProps.text.c_str()];
    _text = text;
  }

  [super updateProps:props oldProps:oldProps];
}

+ (BOOL)shouldBeRecycled {
  return NO;
}

Class<RCTComponentViewProtocol> AcvilaSourceTextRunCls(void) {
  return AcvilaSourceTextRun.class;
}

@end
