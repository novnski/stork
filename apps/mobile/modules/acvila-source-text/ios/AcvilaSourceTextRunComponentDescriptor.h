#pragma once

#include "AcvilaSourceTextRunShadowNode.h"

#include <react/renderer/componentregistry/ComponentDescriptorProviderRegistry.h>
#include <react/renderer/core/ConcreteComponentDescriptor.h>

namespace facebook::react {
using AcvilaSourceTextRunComponentDescriptor =
    ConcreteComponentDescriptor<AcvilaSourceTextRunShadowNode>;

void AcvilaSourceTextRunSpec_registerComponentDescriptorsFromCodegen(
    std::shared_ptr<const ComponentDescriptorProviderRegistry> registry);
} // namespace facebook::react
