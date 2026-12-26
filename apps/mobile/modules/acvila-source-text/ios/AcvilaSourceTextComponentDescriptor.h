#pragma once

#include "AcvilaSourceTextShadowNode.h"

#include <react/renderer/componentregistry/ComponentDescriptorProviderRegistry.h>
#include <react/renderer/core/ConcreteComponentDescriptor.h>

namespace facebook::react {
using AcvilaSourceTextComponentDescriptor =
    ConcreteComponentDescriptor<AcvilaSourceTextShadowNode>;

void AcvilaSourceTextSpec_registerComponentDescriptorsFromCodegen(
    std::shared_ptr<const ComponentDescriptorProviderRegistry> registry);
} // namespace facebook::react
