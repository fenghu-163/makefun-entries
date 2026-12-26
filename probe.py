"""Untimed. Change search order without changing any theoretical minimum."""
import json
import sys

import check


def footprint(roots):
    # Identity deduplication is essential for the cyclic adjacency lists.
    todo, visited, size = [roots], set(), 0
    while todo:
        node = todo.pop()
        if id(node) in visited:
            continue
        visited.add(id(node))
        size += sys.getsizeof(node)
        if isinstance(node, dict):
            todo.extend(node.keys())
            todo.extend(node.values())
        elif isinstance(node, (list, tuple)):
            todo.extend(node)
        else:
            assert isinstance(node, int)
    return {"objects": len(visited), "bytes": size}


def twin(n, board, weights):
    # Transpose positions, home squares and prices. Bottom right is fixed.
    def transpose(i):
        return i % n * n + i // n
    b, w = [0]*(n*n), [0]*(n*n)
    for i, t in enumerate(board):
        if t:
            label = transpose(t-1)+1
            b[transpose(i)] = label
            w[label] = weights[t]
    return n, b, w


def main():
    check.gate()
    solvers = check.load_solvers()
    oracle = json.loads((check.OUT/"oracle.json").read_bytes())
    sizes = {who: footprint(fn.__globals__["grids"]) for who, fn in solvers.items()}
    count = changed = 0
    for key in reversed(oracle):
        rows = check.cases((check.WORK/key/check.filename(key)).read_bytes())
        for puzzle, cost in zip(reversed(rows), reversed(oracle[key]), strict=True):
            check.gate()
            transposed = twin(*puzzle)
            assert twin(*transposed) == puzzle
            for who, fn in solvers.items():
                assert fn(*transposed) == cost, (who, key, transposed)
            count += 1
            changed += int(puzzle != transposed)
    report = {"grids": sizes, "transposed_per_solver": count, "changed": changed,
              "min_mib": check.low}
    print(report)
    check.save("probe.json", report)


if __name__ == "__main__":
    main()
