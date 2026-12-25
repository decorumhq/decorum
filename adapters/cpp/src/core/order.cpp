// Generated from core/ by `lake exe render`. Don't edit it.

#include "core/order.hpp"

namespace decorum::core {

/// Goes through everything in `left` once. The next time, it goes through the rest in the opposite direction, so
/// it's fast no matter if a list starts or ends with what the others need.
DECORUM_APART static Order order_pass(const Order& o) {
  Order next = o;
  next.left = List<Links>{};
  return prelude::fold<Order>(
    o.left,
    [&](const Order& o2, const Links& x) -> Order {
      if (prelude::all(x.needs, [&](const std::string& n) { return prelude::contains(o2.names, n); })) {
        Order next2 = o2;
        next2.names = prelude::append<std::string>(o2.names, List<std::string>{x.name});
        return next2;
      }
      Order next2 = o2;
      next2.left = prelude::append<Links>(List<Links>{x}, o2.left);
      return next2;
    },
    next
  );
}

DECORUM_APART Order web_order(const List<Links>& web) {
  return prelude::fold<Order>(
    web,
    [&](const Order& o, const Links&) -> Order { return o.left.empty() ? o : order_pass(o); },
    Order{.left = web}
  );
}

DECORUM_APART List<std::string> unseen(const List<std::string>& seen, const List<std::string>& names) {
  return prelude::fold<List<std::string>>(
    names,
    [&](const List<std::string>& all, const std::string& x) -> List<std::string> {
      return prelude::contains(seen, x) || prelude::contains(all, x)
        ? all
        : prelude::append<std::string>(all, List<std::string>{x});
    },
    List<std::string>{}
  );
}

}  // namespace decorum::core
