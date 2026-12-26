#pragma once

#include <react/renderer/components/AcvilaSourceTextSpec/EventEmitters.h>
#include <react/renderer/components/AcvilaSourceTextSpec/Props.h>
#include <react/renderer/components/AcvilaSourceTextSpec/States.h>
#include <react/renderer/components/view/ConcreteViewShadowNode.h>

namespace facebook::react {
extern const char AcvilaSourceTextRunComponentName[];

using AcvilaSourceTextRunShadowNode =
    ConcreteViewShadowNode<AcvilaSourceTextRunComponentName, AcvilaSourceTextRunProps,
                           AcvilaSourceTextRunEventEmitter, AcvilaSourceTextRunState>;
} // namespace facebook::react
