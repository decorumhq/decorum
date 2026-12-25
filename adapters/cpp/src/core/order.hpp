// Generated from core/ by `lake exe render`. Don't edit it.

// # Working things out in order
//
// Facts need each other, and what is known was made from other things that are known. If two facts both need two
// others, which both need two more, the number of paths doubles with every level. Definitions like `todo` follow
// every path, because that is the simplest way to say what they mean. Right after such a definition comes a faster
// one, with a theorem that both always give the same result. The theorem is marked with `@[csimp]`, so Lean compiles
// the faster one, and `Render.Extract` translates it.
//
// The faster ones first sort the names, so that each comes after everything it needs. Then a single loop is enough, in
// which every name is worked out once.
#pragma once

#include "prelude.hpp"

namespace decorum::core {

/// A name and the names that it needs.
struct Links {
  std::string name;
  List<std::string> needs;

  bool operator==(const Links&) const = default;
};

/// `names` are sorted: each comes after everything it needs. `left` has the ones that are still missing
/// something.
struct Order {
  List<std::string> names = {};
  List<Links> left = {};

  bool operator==(const Order&) const = default;
};

/// Sorts the names of `web`. The ones in `left` need themselves, directly or through others, or they need such a
/// name.
Order web_order(const List<Links>& web);

/// `names` without the ones in `seen` and without repeats.
List<std::string> unseen(const List<std::string>& seen, const List<std::string>& names);

}  // namespace decorum::core
