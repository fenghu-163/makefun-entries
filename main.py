import os


def solve(data: bytes) -> bytes:
    nums = list(map(int, data.split()))
    if not nums:
        return b""
    t_cases = nums[0]
    if t_cases <= 0:
        return b""

    pos = 1
    out = []
    out_append = out.append

    for _ in range(t_cases):
        n = nums[pos]
        m = nums[pos + 1]
        s = nums[pos + 2]
        t = nums[pos + 3]
        pos += 4
        if m == 0:
            out_append("0")
            continue

        end_pos = pos + m * 3
        edge_iter = zip(
            nums[pos:end_pos:3],
            nums[pos + 1 : end_pos : 3],
            nums[pos + 2 : end_pos : 3],
        )
        pos = end_pos

        base_flow = 0
        s_cap = [0] * n
        t_cap = [0] * n
        g = [{} for _ in range(n)]

        for u, v, c in edge_iter:
            if c <= 0 or u == v or v == s or u == t:
                continue
            if u == s:
                if v == t:
                    base_flow += c
                else:
                    s_cap[v] += c
                continue
            if v == t:
                t_cap[u] += c
                continue
            gu = g[u]
            if v in gu:
                gu[v] += c
            else:
                gu[v] = c
                gv = g[v]
                if u not in gv:
                    gv[u] = 0

        # Exact 2-hop S -> v -> D pre-push, S-out vertex-capacity capping,
        # and isolated terminal endpoint pruning in O(N + deg(S-neighbors)).
        s_nodes = []
        t_nodes = []
        s_sum = 0
        t_sum = 0
        s_append = s_nodes.append
        t_append = t_nodes.append

        for v in range(n):
            sv = s_cap[v]
            tv = t_cap[v]
            if sv:
                if tv:
                    if sv < tv:
                        base_flow += sv
                        tv -= sv
                        s_cap[v] = 0
                        if g[v]:
                            t_cap[v] = tv
                            t_append(v)
                            t_sum += tv
                        else:
                            t_cap[v] = 0
                    elif tv < sv:
                        base_flow += tv
                        sv -= tv
                        t_cap[v] = 0
                        gv = g[v]
                        if gv:
                            lim = sum(gv.values())
                            if sv > lim:
                                sv = lim
                            if sv:
                                s_cap[v] = sv
                                s_append(v)
                                s_sum += sv
                            else:
                                s_cap[v] = 0
                        else:
                            s_cap[v] = 0
                    else:
                        base_flow += sv
                        s_cap[v] = 0
                        t_cap[v] = 0
                else:
                    gv = g[v]
                    if gv:
                        lim = sum(gv.values())
                        if sv > lim:
                            sv = lim
                        if sv:
                            s_cap[v] = sv
                            s_append(v)
                            s_sum += sv
                        else:
                            s_cap[v] = 0
                    else:
                        s_cap[v] = 0
            elif tv:
                if g[v]:
                    t_append(v)
                    t_sum += tv
                else:
                    t_cap[v] = 0

        if s_sum == 0 or t_sum == 0:
            out_append(str(base_flow))
            continue

        flow = 0
        rem_s = s_sum
        rem_t = t_sum
        phases = 0
        use_hlpp = False

        # Stage 1: Reverse-BFS Dinic on decoupled terminal arrays (dist == 1 -> D)
        while rem_s > 0 and rem_t > 0:
            dist = [-1] * n
            q = []
            q_append = q.append
            for u in t_nodes:
                if t_cap[u]:
                    dist[u] = 1
                    q_append(u)
            if not q:
                break

            stop_d = n
            for v in q:
                dv = dist[v]
                if dv >= stop_d:
                    break
                nd = dv + 1
                for u in g[v]:
                    if dist[u] == -1 and g[u][v]:
                        dist[u] = nd
                        if s_cap[u]:
                            stop_d = nd
                        else:
                            q_append(u)

            if stop_d == n:
                break

            # Adaptive handoff to Phase-1 HLPP on multi-round / deep grid regimes
            if phases >= 8 or (phases >= 1 and stop_d >= 16):
                use_hlpp = True
                break
            phases += 1

            # Zero-stack fast path for 3-hop paths (S -> u -> v -> D)
            if stop_d == 2:
                phase_flow = 0
                for u in s_nodes:
                    if dist[u] != 2:
                        continue
                    rem = s_cap[u]
                    if not rem:
                        continue
                    if rem > rem_t:
                        rem = rem_t
                    pushed_u = 0
                    gu = g[u]
                    for v, c in gu.items():
                        if c and dist[v] == 1:
                            tv = t_cap[v]
                            if tv:
                                p = rem if rem < c else c
                                if tv < p:
                                    p = tv
                                gu[v] = c - p
                                g[v][u] += p
                                t_cap[v] = tv - p
                                if tv == p:
                                    dist[v] = -1
                                pushed_u += p
                                rem -= p
                                if rem == 0:
                                    break
                    if pushed_u:
                        s_cap[u] -= pushed_u
                        phase_flow += pushed_u
                        rem_t -= pushed_u
                        if rem_t == 0:
                            break
                if not phase_flow:
                    break
                flow += phase_flow
                rem_s -= phase_flow
                if rem_s and rem_t:
                    t_nodes = [u for u in t_nodes if t_cap[u]]
                    s_nodes = [u for u in s_nodes if s_cap[u]]
                continue

            iters = [None] * n
            cur_edge = [-1] * n

            def dfs(u: int, rem: int) -> int:
                du = dist[u]
                gu = g[u]
                it_u = iters[u]
                if it_u is None:
                    it_u = iter(gu.items())
                    iters[u] = it_u
                pushed = 0
                ce = cur_edge[u]
                if du == 2:
                    if ce >= 0:
                        c = gu[ce]
                        if c and dist[ce] == 1:
                            tv = t_cap[ce]
                            if tv:
                                p = rem if rem < c else c
                                if tv < p:
                                    p = tv
                                gu[ce] = c - p
                                g[ce][u] += p
                                t_cap[ce] = tv - p
                                if tv == p:
                                    dist[ce] = -1
                                pushed += p
                                rem -= p
                                if rem == 0:
                                    if c == p or tv == p:
                                        cur_edge[u] = -1
                                    return pushed
                        cur_edge[u] = -1
                    for v, c in it_u:
                        if c and dist[v] == 1:
                            tv = t_cap[v]
                            if tv:
                                p = rem if rem < c else c
                                if tv < p:
                                    p = tv
                                gu[v] = c - p
                                g[v][u] += p
                                t_cap[v] = tv - p
                                if tv == p:
                                    dist[v] = -1
                                pushed += p
                                rem -= p
                                if rem == 0:
                                    if c > p and tv > p:
                                        cur_edge[u] = v
                                    return pushed
                    dist[u] = -1
                    return pushed

                du_m1 = du - 1
                if ce >= 0:
                    c = gu[ce]
                    if c and dist[ce] == du_m1:
                        cb = rem if rem < c else c
                        p = dfs(ce, cb)
                        if p:
                            gu[ce] = c - p
                            g[ce][u] += p
                            pushed += p
                            rem -= p
                            if rem == 0:
                                if c == p:
                                    cur_edge[u] = -1
                                return pushed
                    cur_edge[u] = -1
                for v, c in it_u:
                    if c and dist[v] == du_m1:
                        cb = rem if rem < c else c
                        p = dfs(v, cb)
                        if p:
                            gu[v] = c - p
                            g[v][u] += p
                            pushed += p
                            rem -= p
                            if rem == 0:
                                if c > p:
                                    cur_edge[u] = v
                                return pushed
                dist[u] = -1
                return pushed

            phase_flow = 0
            for u in s_nodes:
                if dist[u] == stop_d:
                    su = s_cap[u]
                    if su:
                        bud = su if su < rem_t else rem_t
                        p = dfs(u, bud)
                        if p:
                            s_cap[u] = su - p
                            phase_flow += p
                            rem_t -= p
                            if rem_t == 0:
                                break

            if not phase_flow:
                break
            flow += phase_flow
            rem_s -= phase_flow
            if rem_s and rem_t:
                t_nodes = [u for u in t_nodes if t_cap[u]]
                s_nodes = [u for u in s_nodes if s_cap[u]]

        # Stage 2: Exact Phase-1 HLPP residual completion with O(1) h==1 sink drain,
        # gap relabeling, min-height current-arc jump, and periodic global relabeling.
        if use_hlpp and rem_s > 0 and rem_t > 0:
            n_lim = n - 1
            h = [n_lim] * n
            count = [0] * n_lim
            q = []
            q_append = q.append
            for u in t_nodes:
                if t_cap[u]:
                    h[u] = 1
                    q_append(u)
            count[1] = len(q)
            hi = 1 if q else 0

            for w in q:
                nh = h[w] + 1
                if nh < n_lim:
                    for v in g[w]:
                        if h[v] == n_lim and g[v][w]:
                            h[v] = nh
                            count[nh] += 1
                            if nh > hi:
                                hi = nh
                            q_append(v)

            excess = [0] * n
            buckets = [[] for _ in range(n_lim)]
            active = [0] * n
            max_h = 0

            for v in s_nodes:
                c = s_cap[v]
                if c:
                    hv = h[v]
                    if hv < n_lim:
                        s_cap[v] = 0
                        excess[v] += c
                        if not active[v]:
                            active[v] = 1
                            buckets[hv].append(v)
                            if hv > max_h:
                                max_h = hv

            nbrs = [list(gu) for gu in g]
            nbr_len = [len(a) for a in nbrs]
            cur = [0] * n
            relabel_cnt = 0
            gr_limit = n << 1
            ex_t = 0

            while max_h > 0:
                b = buckets[max_h]
                if not b:
                    max_h -= 1
                    continue
                u = b.pop()
                active[u] = 0
                if h[u] != max_h:
                    continue
                ex = excess[u]
                if not ex:
                    continue

                hu = max_h
                if hu == 1:
                    tc = t_cap[u]
                    if tc >= ex:
                        t_cap[u] = tc - ex
                        ex_t += ex
                        excess[u] = 0
                        if ex_t >= rem_t:
                            break
                        continue
                    if tc:
                        t_cap[u] = 0
                        ex_t += tc
                        ex -= tc
                        if ex_t >= rem_t:
                            break
                else:
                    gu = g[u]
                    nu = nbrs[u]
                    deg = nbr_len[u]
                    idx = cur[u]
                    target_h = hu - 1
                    bt_append = buckets[target_h].append
                    while idx < deg:
                        v = nu[idx]
                        if h[v] == target_h:
                            c = gu[v]
                            if c:
                                if c >= ex:
                                    gu[v] = c - ex
                                    g[v][u] += ex
                                    excess[v] += ex
                                    if not active[v]:
                                        active[v] = 1
                                        bt_append(v)
                                    cur[u] = idx if c > ex else idx + 1
                                    ex = 0
                                    break
                                gu[v] = 0
                                g[v][u] += c
                                excess[v] += c
                                if not active[v]:
                                    active[v] = 1
                                    bt_append(v)
                                ex -= c
                        idx += 1

                excess[u] = ex
                if ex > 0:
                    c_hu = count[hu] - 1
                    count[hu] = c_hu
                    if c_hu == 0:
                        h[u] = n_lim
                        if hu < hi:
                            for w in range(n):
                                hw = h[w]
                                if hu < hw < n_lim:
                                    h[w] = n_lim
                            for hh in range(hu + 1, hi + 1):
                                count[hh] = 0
                                buckets[hh].clear()
                        hi = hu - 1
                        max_h = hu - 1
                    else:
                        min_nh = n_lim
                        min_idx = 0
                        gu = g[u]
                        nu = nbrs[u]
                        for ei in range(nbr_len[u]):
                            v = nu[ei]
                            if gu[v]:
                                hv = h[v]
                                if hv < min_nh:
                                    min_nh = hv
                                    min_idx = ei
                                    if hv == hu:
                                        break
                        new_h = min_nh + 1
                        if new_h < n_lim:
                            h[u] = new_h
                            cur[u] = min_idx
                            count[new_h] += 1
                            if new_h > hi:
                                hi = new_h
                            active[u] = 1
                            buckets[new_h].append(u)
                            if new_h > max_h:
                                max_h = new_h
                        else:
                            h[u] = n_lim
                        relabel_cnt += 1
                        if relabel_cnt >= gr_limit:
                            relabel_cnt = 0
                            h = [n_lim] * n
                            count = [0] * n_lim
                            buckets = [[] for _ in range(n_lim)]
                            active = [0] * n
                            q = []
                            q_append = q.append
                            max_h = 0
                            for w in t_nodes:
                                if t_cap[w]:
                                    h[w] = 1
                                    q_append(w)
                                    if excess[w]:
                                        active[w] = 1
                                        buckets[1].append(w)
                                        max_h = 1
                            count[1] = len(q)
                            hi = 1 if q else 0
                            for w in q:
                                nh = h[w] + 1
                                if nh < n_lim:
                                    for v in g[w]:
                                        if h[v] == n_lim and g[v][w]:
                                            h[v] = nh
                                            count[nh] += 1
                                            if nh > hi:
                                                hi = nh
                                            q_append(v)
                                            if excess[v]:
                                                active[v] = 1
                                                buckets[nh].append(v)
                                                if nh > max_h:
                                                    max_h = nh
                            cur = [0] * n

            flow += ex_t

        out_append(str(base_flow + flow))

    return ("\n".join(out) + "\n").encode("ascii")


def _read_all(path: str, o_bin: int) -> bytes:
    fd = os.open(path, os.O_RDONLY | o_bin)
    try:
        sz = os.fstat(fd).st_size
        if sz <= 0:
            return b""
        buf = os.read(fd, sz)
        if len(buf) == sz:
            return buf
        parts = [buf]
        while True:
            chunk = os.read(fd, 65536)
            if not chunk:
                break
            parts.append(chunk)
        return b"".join(parts)
    finally:
        os.close(fd)


def _write_all(path: str, data: bytes, o_bin: int) -> None:
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC | o_bin, 0o666)
    try:
        mv = memoryview(data)
        total = len(mv)
        written = 0
        while written < total:
            written += os.write(fd, mv[written:])
    finally:
        os.close(fd)


def main() -> None:
    in_dir = os.environ.get("MAKEFUN_INPUT_DIR") or "/input"
    out_dir = os.environ.get("MAKEFUN_OUTPUT_DIR") or "/output"
    if os.path.isdir(in_dir):
        os.makedirs(out_dir, exist_ok=True)
        o_bin = getattr(os, "O_BINARY", 0)
        for name in sorted(os.listdir(in_dir)):
            if name.endswith(".in"):
                data = _read_all(os.path.join(in_dir, name), o_bin)
                res = solve(data)
                _write_all(os.path.join(out_dir, name[:-3] + ".out"), res, o_bin)
    else:
        import sys

        data = sys.stdin.buffer.read()
        if data.strip():
            sys.stdout.buffer.write(solve(data))


if __name__ == "__main__":
    main()
