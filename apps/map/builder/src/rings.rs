use std::collections::{HashMap, VecDeque};

/// Joins ways that share end nodes into closed rings and open chains, as node id lists.
/// Multipolygon members may point either way (`may_reverse`); coastline ways never do.
pub fn assemble(ways: &[Vec<i64>], may_reverse: bool) -> (Vec<Vec<i64>>, Vec<Vec<i64>>) {
    let mut by_start: HashMap<i64, Vec<usize>> = HashMap::new();
    let mut by_end: HashMap<i64, Vec<usize>> = HashMap::new();
    let mut used = vec![false; ways.len()];
    for (i, way) in ways.iter().enumerate() {
        if way.len() < 2 {
            used[i] = true;
            continue;
        }
        by_start.entry(way[0]).or_default().push(i);
        by_end.entry(*way.last().unwrap()).or_default().push(i);
    }

    let take = |index: &HashMap<i64, Vec<usize>>, used: &mut [bool], node: i64| -> Option<usize> {
        let j = index.get(&node)?.iter().copied().find(|&j| !used[j])?;
        used[j] = true;
        Some(j)
    };

    let (mut closed, mut open) = (Vec::new(), Vec::new());
    for i in 0..ways.len() {
        if used[i] {
            continue;
        }
        used[i] = true;
        let mut seq: VecDeque<(usize, bool)> = VecDeque::from([(i, false)]);
        let mut first = ways[i][0];
        let mut last = *ways[i].last().unwrap();
        let is_closed = loop {
            if first == last {
                break true;
            }
            if let Some(j) = take(&by_start, &mut used, last) {
                seq.push_back((j, false));
                last = *ways[j].last().unwrap();
                continue;
            }
            if may_reverse && let Some(j) = take(&by_end, &mut used, last) {
                seq.push_back((j, true));
                last = ways[j][0];
                continue;
            }
            if let Some(j) = take(&by_end, &mut used, first) {
                seq.push_front((j, false));
                first = ways[j][0];
                continue;
            }
            if may_reverse && let Some(j) = take(&by_start, &mut used, first) {
                seq.push_front((j, true));
                first = *ways[j].last().unwrap();
                continue;
            }
            break false;
        };
        let mut chain: Vec<i64> = Vec::new();
        for (k, (j, reversed)) in seq.iter().enumerate() {
            let way: Vec<i64> = if *reversed {
                ways[*j].iter().rev().copied().collect()
            } else {
                ways[*j].clone()
            };
            chain.extend_from_slice(if k == 0 { &way[..] } else { &way[1..] });
        }
        if is_closed && chain.len() >= 4 {
            closed.push(chain);
        } else if !is_closed {
            open.push(chain);
        }
    }
    (closed, open)
}

#[cfg(test)]
mod tests {
    use super::assemble;

    #[test]
    fn joins_ways_in_any_order() {
        let ways = vec![vec![3, 4, 1], vec![1, 2, 3]];
        let (closed, open) = assemble(&ways, false);
        assert_eq!(closed.len(), 1);
        assert!(open.is_empty());
        assert_eq!(closed[0].len(), 5);
    }

    #[test]
    fn reverses_multipolygon_members() {
        let ways = vec![vec![1, 2, 3], vec![1, 4, 3]];
        assert_eq!(assemble(&ways, true).0.len(), 1);
        assert_eq!(assemble(&ways, false).0.len(), 0);
    }

    #[test]
    fn keeps_open_chains() {
        let ways = vec![vec![1, 2], vec![2, 3], vec![7, 8]];
        let (closed, open) = assemble(&ways, false);
        assert!(closed.is_empty());
        assert_eq!(open.len(), 2);
    }
}
