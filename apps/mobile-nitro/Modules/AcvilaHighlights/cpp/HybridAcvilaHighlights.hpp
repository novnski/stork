#pragma once

#include <AcvilaHighlights/HybridAcvilaHighlightsSpec.hpp>

namespace margelo::nitro::app::acvilahighlights {

class HybridAcvilaHighlights : public HybridAcvilaHighlightsSpec {
public:
  HybridAcvilaHighlights() = default;

  std::optional<ArrayBuffer> tokenize(const std::string& source, double language) override;
};

} // namespace margelo::nitro::app::acvilahighlights
