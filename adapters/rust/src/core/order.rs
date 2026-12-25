// Generated from core/ by `lake exe render`. Don't edit it.

//! # Working things out in order
//!
//! Facts need each other, and what is known was made from other things that are known. If two facts both need two
//! others, which both need two more, the number of paths doubles with every level. Definitions like `todo` follow
//! every path, because that is the simplest way to say what they mean. Right after such a definition comes a faster
//! one, with a theorem that both always give the same result. The theorem is marked with `@[csimp]`, so Lean compiles
//! the faster one, and `Render.Extract` translates it.
//!
//! The faster ones first sort the names, so that each comes after everything it needs. Then a single loop is enough, in
//! which every name is worked out once.

use crate::prelude::{self};
use crate::prelude::{List, Str};

/// A name and the names that it needs.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Links {
    pub name: Str,
    pub needs: List<Str>,
}

pub type Web = List<Links>;

/// `names` are sorted: each comes after everything it needs. `left` has the ones that are still missing
/// something.
#[derive(Default, Clone, Debug, PartialEq, Eq)]
pub struct Order {
    pub names: List<Str>,
    pub left: Web,
}

/// Goes through everything in `left` once. The next time, it goes through the rest in the opposite direction, so
/// it's fast no matter if a list starts or ends with what the others need.
fn order_pass(o: Order) -> Order {
    o.left.iter().fold(Order { left: List::new(), ..o.clone() }, |o2, x| {
        if x.needs.iter().all(|n| prelude::includes(&o2.names, n)) {
            Order { names: o2.names.iter().cloned().chain([x.name.clone()]).collect::<List<_>>(), ..o2 }
        } else {
            Order { left: [x.clone()].into_iter().chain(o2.left.iter().cloned()).collect::<List<_>>(), ..o2 }
        }
    })
}

/// Sorts the names of `web`. The ones in `left` need themselves, directly or through others, or they need such a
/// name.
pub(super) fn web_order(web: &[Links]) -> Order {
    web.iter().fold(Order { names: List::new(), left: List::from(web) }, |o, _| {
        if o.left.is_empty() { o } else { order_pass(o) }
    })
}

/// `names` without the ones in `seen` and without repeats.
pub(super) fn unseen(seen: &[Str], names: &[Str]) -> List<Str> {
    names.iter().fold(List::new(), |all, x| {
        if prelude::includes(seen, x) || prelude::includes(&all, x) {
            all
        } else {
            all.iter().cloned().chain([x.clone()]).collect::<List<_>>()
        }
    })
}
