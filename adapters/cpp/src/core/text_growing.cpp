// Generated from core/ by `lake exe render`. Don't edit it.

#include "core/text_growing.hpp"

namespace decorum::core {

DECORUM_APART TextGrowing text_growing_add(const TextGrowing& g, const std::string& piece) {
  if (prelude::size(g.recent) < 64) {
    TextGrowing next = g;
    next.recent = prelude::append<std::string>(g.recent, List<std::string>{piece});
    return next;
  }
  if (prelude::size(g.blocks) < 64) {
    TextGrowing next = g;
    next.blocks = prelude::append<List<std::string>>(g.blocks, List<List<std::string>>{g.recent});
    next.recent = List<std::string>{piece};
    return next;
  }
  return TextGrowing{
    .full = prelude::append<List<List<std::string>>>(g.full, List<List<List<std::string>>>{g.blocks}),
    .blocks = List<List<std::string>>{g.recent},
    .recent = List<std::string>{piece}
  };
}

DECORUM_APART List<std::string> text_growing_pieces(const TextGrowing& g) {
  return prelude::append<std::string>(
    prelude::flat_map(
      prelude::append<List<std::string>>(
        prelude::flat_map(
          g.full,
          [&](const List<List<std::string>>& blocks) -> List<List<std::string>> { return blocks; }
        ),
        g.blocks
      ),
      [&](const List<std::string>& block) -> List<std::string> { return block; }
    ),
    g.recent
  );
}

std::string text_growing_text(const TextGrowing& g) {
  return prelude::join(text_growing_pieces(g), "");
}

bool text_growing_is_empty(const TextGrowing& g) {
  return g.recent.empty();
}

}  // namespace decorum::core
