#pragma once

#include "HybridAcvilaHighlightsSpec.hpp"

namespace margelo::nitro::acvilahighlights {

class HybridAcvilaHighlights : public HybridAcvilaHighlightsSpec {
public:
  HybridAcvilaHighlights() : HybridObject(TAG) {}

  std::optional<std::shared_ptr<ArrayBuffer>> tokenize(SourceText source,
                                                       double language) override;
};

} // namespace margelo::nitro::acvilahighlights
