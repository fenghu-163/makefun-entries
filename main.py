import os
import sys


def strip_redundant(chosen: list[int], comp_rem: int) -> list[int]:
    g = len(chosen)
    if g <= 1:
        return chosen
    suff = [0] * g
    acc = 0
    for i in range(g - 1, 0, -1):
        acc |= chosen[i]
        suff[i - 1] = acc
    kept = []
    kept_or = 0
    for i in range(g):
        if (kept_or | suff[i]) != comp_rem:
            kept.append(chosen[i])
            kept_or |= chosen[i]
    return kept


def polish_cover(
    chosen: list[int],
    full_comp: int,
    col_bit: dict[int, int],
    rows: list[int],
) -> list[int]:
    chosen = strip_redundant(chosen, full_comp)
    while len(chosen) >= 2:
        g = len(chosen)
        suff = [0] * g
        acc = 0
        for idx in range(g - 1, 0, -1):
            acc |= chosen[idx]
            suff[idx - 1] = acc
        swapped = False
        pref_i = 0
        for i in range(g - 1):
            mid_or = 0
            for j in range(i + 1, g):
                other_union = pref_i | mid_or | suff[j]
                need = full_comp & ~other_union
                if not need:
                    chosen = chosen[:i] + chosen[i + 1 : j] + chosen[j + 1 :]
                    swapped = True
                    break
                b0 = need & -need
                m = col_bit[b0]
                rem_n = need ^ b0
                while rem_n and m:
                    b = rem_n & -rem_n
                    rem_n ^= b
                    m &= col_bit[b]
                if m:
                    rep = rows[(m & -m).bit_length() - 1]
                    chosen = chosen[:i] + chosen[i + 1 : j] + chosen[j + 1 :] + [rep]
                    swapped = True
                    break
                mid_or |= chosen[j]
            if swapped:
                break
            pref_i |= chosen[i]
        if not swapped:
            break
        chosen = strip_redundant(chosen, full_comp)
    return chosen


def solve_component(comp_rem: int, c_rows: list[int], c_col: dict[int, int]) -> int:
    u = comp_rem.bit_count()
    if c_rows[0] == comp_rem:
        return 1

    # 1. Compact conflict-degree-reindexed component representation (0..u-1)
    old_elems = []
    x = comp_rem
    while x:
        b = x & -x
        x ^= b
        old_elems.append(b)
    old_adj = {b: 0 for b in old_elems}
    for s in c_rows:
        x = s
        while x:
            b = x & -x
            x ^= b
            old_adj[b] |= s

    ordered_old = sorted(
        old_elems,
        key=lambda b: (old_adj[b].bit_count(), c_col[b].bit_count()),
    )
    remap_bit = {old_b: (1 << e) for e, old_b in enumerate(ordered_old)}
    full_comp = (1 << u) - 1

    remapped = []
    for s in c_rows:
        ns = 0
        x = s
        while x:
            b = x & -x
            x ^= b
            ns |= remap_bit[b]
        remapped.append(ns)

    rows = sorted(remapped, key=int.bit_count, reverse=True)
    m_cnt = len(rows)
    orig_sz = [s.bit_count() for s in rows]
    max_sz0 = orig_sz[0]
    if max_sz0 == u:
        return 1

    row_of_bit: dict[int, int] = {}
    sz_of_bit: dict[int, int] = {}
    col_bit: dict[int, int] = {}
    adj_bit: dict[int, int] = {}
    col_list_raw: dict[int, list[tuple[int, int, int]]] = {}

    for e in range(u):
        eb = 1 << e
        col_bit[eb] = 0
        adj_bit[eb] = eb
        col_list_raw[eb] = []

    for i, s in enumerate(rows):
        bit_i = 1 << i
        sz_i = orig_sz[i]
        row_of_bit[bit_i] = s
        sz_of_bit[bit_i] = sz_i
        x = s
        while x:
            eb = x & -x
            x ^= eb
            col_bit[eb] |= bit_i
            adj_bit[eb] |= s
            col_list_raw[eb].append((bit_i, s, sz_i))

    col_list = {eb: tuple(lst) for eb, lst in col_list_raw.items()}

    prefix_len = (m_cnt if m_cnt > u else u) + 2
    prefix_sz = [0] * prefix_len
    acc_sz = 0
    for k in range(1, prefix_len):
        if k <= m_cnt:
            acc_sz += orig_sz[k - 1]
        prefix_sz[k] = acc_sz

    # 2. Root lower bounds + multi-strategy constructive UB + k<=2 fast exit + 0/1-slack probe
    lb_prefix_vol = 1
    while prefix_sz[lb_prefix_vol] < u:
        lb_prefix_vol += 1

    lb_adj_pack = 0
    p = full_comp
    while p:
        b = p & -p
        lb_adj_pack += 1
        p &= ~adj_bit[b]

    elems_by_col = sorted(
        (1 << e for e in range(u)),
        key=lambda eb: col_bit[eb].bit_count(),
    )
    lb_col_pack = 0
    p = full_comp
    for eb in elems_by_col:
        if p & eb:
            lb_col_pack += 1
            p &= ~adj_bit[eb]
            if not p:
                break

    lb = lb_prefix_vol
    if lb_adj_pack > lb:
        lb = lb_adj_pack
    if lb_col_pack > lb:
        lb = lb_col_pack
    if lb < 2:
        lb = 2

    all_avail = (1 << m_cnt) - 1

    # (a) Standard max-gain greedy
    uncov = full_comp
    c1 = []
    while uncov:
        best_s = 0
        best_g = 0
        for s in rows:
            g = (s & uncov).bit_count()
            if g > best_g:
                best_g = g
                best_s = s
        c1.append(best_s)
        uncov &= ~best_s
    c1 = polish_cover(c1, full_comp, col_bit, rows)
    ub = len(c1)
    if lb >= ub:
        return ub

    # (b) Integer rarity-weighted greedy
    w_el = {1 << e: 65536 // col_bit[1 << e].bit_count() for e in range(u)}
    uncov = full_comp
    c2 = []
    while uncov:
        best_s = 0
        best_sc = -1
        for s in rows:
            ov = s & uncov
            if ov:
                sc = 0
                x = ov
                while x:
                    b = x & -x
                    x ^= b
                    sc += w_el[b]
                if sc > best_sc:
                    best_sc = sc
                    best_s = s
        c2.append(best_s)
        uncov &= ~best_s
    c2 = polish_cover(c2, full_comp, col_bit, rows)
    if len(c2) < ub:
        ub = len(c2)
        if lb >= ub:
            return ub

    # (c) Rarest-element-first greedy
    uncov = full_comp
    c3 = []
    for eb in elems_by_col:
        if uncov & eb:
            best_s = 0
            best_g = 0
            for _, s, _ in col_list[eb]:
                g = (s & uncov).bit_count()
                if g > best_g:
                    best_g = g
                    best_s = s
            c3.append(best_s)
            uncov &= ~best_s
            if not uncov:
                break
    c3 = polish_cover(c3, full_comp, col_bit, rows)
    if len(c3) < ub:
        ub = len(c3)
        if lb >= ub:
            return ub

    # Root k == 2 exact fast exit
    if lb == 2:
        eb0 = elems_by_col[0]
        avail_k2 = all_avail
        for rb1, s1, sz1 in col_list[eb0]:
            avail_k2 ^= rb1
            if sz1 + max_sz0 < u:
                break
            need = full_comp ^ s1
            rem_need = u - sz1
            for rb2, s2, sz2 in col_list[need & -need]:
                if sz2 < rem_need:
                    break
                if (avail_k2 & rb2) and (s2 & need) == need:
                    return 2
        lb = 3
        if lb >= ub:
            return ub

    # Bounded (<= 192 nodes) 0/1-slack min-degree partition probe
    probe_nodes = 0

    def probe(rem_uncov: int, depth: int) -> None:
        nonlocal ub, probe_nodes
        if not rem_uncov:
            if depth < ub:
                ub = depth
            return
        if probe_nodes >= 192 or ub <= lb:
            return
        rem_cnt = rem_uncov.bit_count()
        if depth + (rem_cnt + max_sz0 - 1) // max_sz0 >= ub:
            return
        for _, s, sz in col_list[rem_uncov & -rem_uncov]:
            if sz < rem_cnt:
                break
            if (s & rem_uncov) == rem_uncov:
                ub = depth + 1
                return
        if depth + 2 >= ub:
            return
        p = rem_uncov
        pk = depth
        while p:
            b = p & -p
            pk += 1
            if pk >= ub:
                return
            p &= ~adj_bit[b]

        probe_nodes += 1
        b0 = 0
        for eb in elems_by_col:
            if rem_uncov & eb:
                b0 = eb
                break
        one_slack = []
        for _, s, _ in col_list[b0]:
            ov = s & ~rem_uncov
            if not ov:
                probe(rem_uncov ^ s, depth + 1)
                if probe_nodes >= 192 or ub <= lb:
                    return
            elif (ov & (ov - 1)) == 0:
                one_slack.append(s & rem_uncov)
        for gain_mask in one_slack:
            probe(rem_uncov ^ gain_mask, depth + 1)
            if probe_nodes >= 192 or ub <= lb:
                return

    probe(full_comp, 0)
    if lb >= ub:
        return ub

    # 3. Exact IDA* dfs with pool-monotone rel-projected transposition cache
    fail_tt: dict[int, tuple[int, int]] = {}

    def dfs(
        uncovered: int,
        avail: int,
        budget: int,
        col_bit=col_bit,
        col_list=col_list,
        adj_bit=adj_bit,
        row_of_bit=row_of_bit,
        sz_of_bit=sz_of_bit,
        prefix_sz=prefix_sz,
        fail_tt=fail_tt,
    ) -> bool:
        if not uncovered:
            return True
        need_cnt = uncovered.bit_count()

        # Step A: budget == 1 fast tuple scan
        if budget == 1:
            for bit_s, s, sz in col_list[uncovered & -uncovered]:
                if sz < need_cnt:
                    return False
                if (avail & bit_s) and (s & uncovered) == uncovered:
                    return True
            return False

        # Step B: O(1) static size bounds
        if not avail or sz_of_bit[avail & -avail] * budget < need_cnt or prefix_sz[budget] < need_cnt:
            return False

        # Step C: O(lb) early-abort conflict packing
        p = uncovered
        pack = 0
        while p:
            b = p & -p
            pack += 1
            if pack > budget:
                return False
            p &= ~adj_bit[b]

        # Step D: Cascading batched deg==1 unit forces + dead-set strip + rel-monotone fail_tt
        entry_uncov = uncovered
        entry_budget = budget
        entry_rel = -1

        while True:
            rel = 0
            forced_bits = 0
            best_deg = 65
            best_cands = 0
            dead = False
            x = uncovered
            while x:
                b = x & -x
                x ^= b
                cands = col_bit[b] & avail
                if not cands:
                    dead = True
                    break
                rel |= cands
                if (cands & (cands - 1)) == 0:
                    forced_bits |= cands
                else:
                    deg = cands.bit_count()
                    if deg < best_deg:
                        best_deg = deg
                        best_cands = cands

            if dead:
                if entry_rel >= 0:
                    tt0 = fail_tt.get(entry_uncov)
                    if tt0 is None or entry_budget > tt0[0] or (entry_budget == tt0[0] and entry_rel.bit_count() > tt0[1].bit_count()):
                        if len(fail_tt) >= 200000:
                            fail_tt.clear()
                        fail_tt[entry_uncov] = (entry_budget, entry_rel)
                return False

            if entry_rel < 0:
                entry_rel = rel
                tt = fail_tt.get(uncovered)
                if tt is not None and budget <= tt[0] and not (rel & ~tt[1]):
                    return False

            if not forced_bits:
                avail = rel
                if uncovered != entry_uncov:
                    tt = fail_tt.get(uncovered)
                    if tt is not None and budget <= tt[0] and not (rel & ~tt[1]):
                        tt0 = fail_tt.get(entry_uncov)
                        if tt0 is None or entry_budget > tt0[0] or (entry_budget == tt0[0] and entry_rel.bit_count() > tt0[1].bit_count()):
                            if len(fail_tt) >= 200000:
                                fail_tt.clear()
                            fail_tt[entry_uncov] = (entry_budget, entry_rel)
                        return False
                if sz_of_bit[avail & -avail] * budget < need_cnt:
                    tt0 = fail_tt.get(entry_uncov)
                    if tt0 is None or entry_budget > tt0[0] or (entry_budget == tt0[0] and entry_rel.bit_count() > tt0[1].bit_count()):
                        if len(fail_tt) >= 200000:
                            fail_tt.clear()
                        fail_tt[entry_uncov] = (entry_budget, entry_rel)
                    if uncovered != entry_uncov:
                        tt1 = fail_tt.get(uncovered)
                        if tt1 is None or budget > tt1[0] or (budget == tt1[0] and avail.bit_count() > tt1[1].bit_count()):
                            if len(fail_tt) >= 200000:
                                fail_tt.clear()
                            fail_tt[uncovered] = (budget, avail)
                    return False
                break

            k_f = forced_bits.bit_count()
            if k_f > budget:
                tt0 = fail_tt.get(entry_uncov)
                if tt0 is None or entry_budget > tt0[0] or (entry_budget == tt0[0] and entry_rel.bit_count() > tt0[1].bit_count()):
                    if len(fail_tt) >= 200000:
                        fail_tt.clear()
                    fail_tt[entry_uncov] = (entry_budget, entry_rel)
                return False

            cov = 0
            y = forced_bits
            while y:
                rb = y & -y
                y ^= rb
                cov |= row_of_bit[rb]
            uncovered &= ~cov
            if not uncovered:
                return True
            avail = rel ^ forced_bits
            budget -= k_f
            if budget == 0:
                tt0 = fail_tt.get(entry_uncov)
                if tt0 is None or entry_budget > tt0[0] or (entry_budget == tt0[0] and entry_rel.bit_count() > tt0[1].bit_count()):
                    if len(fail_tt) >= 200000:
                        fail_tt.clear()
                    fail_tt[entry_uncov] = (entry_budget, entry_rel)
                return False

            need_cnt = uncovered.bit_count()
            if budget == 1:
                for bit_s, s, sz in col_list[uncovered & -uncovered]:
                    if sz < need_cnt:
                        break
                    if (avail & bit_s) and (s & uncovered) == uncovered:
                        return True
                tt0 = fail_tt.get(entry_uncov)
                if tt0 is None or entry_budget > tt0[0] or (entry_budget == tt0[0] and entry_rel.bit_count() > tt0[1].bit_count()):
                    if len(fail_tt) >= 200000:
                        fail_tt.clear()
                    fail_tt[entry_uncov] = (entry_budget, entry_rel)
                return False

            if not avail or sz_of_bit[avail & -avail] * budget < need_cnt or prefix_sz[budget] < need_cnt:
                tt0 = fail_tt.get(entry_uncov)
                if tt0 is None or entry_budget > tt0[0] or (entry_budget == tt0[0] and entry_rel.bit_count() > tt0[1].bit_count()):
                    if len(fail_tt) >= 200000:
                        fail_tt.clear()
                    fail_tt[entry_uncov] = (entry_budget, entry_rel)
                return False

            p = uncovered
            pack = 0
            over_pack = False
            while p:
                b = p & -p
                pack += 1
                if pack > budget:
                    over_pack = True
                    break
                p &= ~adj_bit[b]
            if over_pack:
                tt0 = fail_tt.get(entry_uncov)
                if tt0 is None or entry_budget > tt0[0] or (entry_budget == tt0[0] and entry_rel.bit_count() > tt0[1].bit_count()):
                    if len(fail_tt) >= 200000:
                        fail_tt.clear()
                    fail_tt[entry_uncov] = (entry_budget, entry_rel)
                return False

        # Step E: Tight budget == 2 fast path
        if budget == 2:
            if best_deg == 2:
                rb1 = best_cands & -best_cands
                rb2 = best_cands ^ rb1
                p1 = row_of_bit[rb1] & uncovered
                p2 = row_of_bit[rb2] & uncovered
                g1_c = p1.bit_count()
                g2_c = p2.bit_count()
                if g2_c > g1_c:
                    rb1, rb2 = rb2, rb1
                    p1, p2 = p2, p1
                    g1_c, g2_c = g2_c, g1_c
                need = uncovered ^ p1
                if not need:
                    return True
                avail1 = avail ^ rb1
                if avail1:
                    rem1 = need_cnt - g1_c
                    if sz_of_bit[avail1 & -avail1] >= rem1:
                        for bit_s, s, sz in col_list[need & -need]:
                            if sz < rem1:
                                break
                            if (avail1 & bit_s) and (s & need) == need:
                                return True
                if p2 & ~p1:
                    need2 = uncovered ^ p2
                    if not need2:
                        return True
                    avail2 = avail1 ^ rb2
                    if avail2:
                        rem2 = need_cnt - g2_c
                        if sz_of_bit[avail2 & -avail2] >= rem2:
                            for bit_s, s, sz in col_list[need2 & -need2]:
                                if sz < rem2:
                                    break
                                if (avail2 & bit_s) and (s & need2) == need2:
                                    return True
            else:
                g1 = 0
                g2 = 0
                x = avail
                while x:
                    rb = x & -x
                    x ^= rb
                    if sz_of_bit[rb] <= g2:
                        break
                    g = (row_of_bit[rb] & uncovered).bit_count()
                    if g > g1:
                        g2 = g1
                        g1 = g
                    elif g > g2:
                        g2 = g
                if g1 + g2 >= need_cnt:
                    cands_2 = []
                    y = best_cands
                    while y:
                        rb = y & -y
                        y ^= rb
                        pa = row_of_bit[rb] & uncovered
                        cands_2.append((pa.bit_count(), rb, pa))
                    cands_2 = sorted(cands_2, reverse=True)
                    avail_cur = avail
                    tried_p = []
                    for ga, rba, pa in cands_2:
                        avail_cur ^= rba
                        if ga + g1 < need_cnt:
                            break
                        dom_p = False
                        for p0 in tried_p:
                            if (pa & p0) == pa:
                                dom_p = True
                                break
                        if dom_p:
                            continue
                        tried_p.append(pa)
                        need = uncovered ^ pa
                        if not need:
                            return True
                        if avail_cur:
                            rem_a = need_cnt - ga
                            if sz_of_bit[avail_cur & -avail_cur] >= rem_a:
                                for bit_s, s, sz in col_list[need & -need]:
                                    if sz < rem_a:
                                        break
                                    if (avail_cur & bit_s) and (s & need) == need:
                                        return True

            tt0 = fail_tt.get(entry_uncov)
            if tt0 is None or entry_budget > tt0[0] or (entry_budget == tt0[0] and entry_rel.bit_count() > tt0[1].bit_count()):
                if len(fail_tt) >= 200000:
                    fail_tt.clear()
                fail_tt[entry_uncov] = (entry_budget, entry_rel)
            if uncovered != entry_uncov:
                tt1 = fail_tt.get(uncovered)
                if tt1 is None or 2 > tt1[0] or (2 == tt1[0] and avail.bit_count() > tt1[1].bit_count()):
                    if len(fail_tt) >= 200000:
                        fail_tt.clear()
                    fail_tt[uncovered] = (2, avail)
            return False

        # Step F: Early-stop top-budget dynamic gain + Hybrid IS+TopSum LB (budget >= 3)
        s_top = 0
        top = []
        min_g = 41
        min_idx = 0
        x = avail
        while x and len(top) < budget:
            rb = x & -x
            x ^= rb
            g = (row_of_bit[rb] & uncovered).bit_count()
            s_top += g
            ic = len(top)
            top.append(g)
            if g < min_g:
                min_g = g
                min_idx = ic
        if s_top < need_cnt:
            while x:
                rb = x & -x
                x ^= rb
                if sz_of_bit[rb] <= min_g:
                    break
                g = (row_of_bit[rb] & uncovered).bit_count()
                if g > min_g:
                    s_top += g - min_g
                    if s_top >= need_cnt:
                        break
                    top[min_idx] = g
                    min_g = top[0]
                    min_idx = 0
                    for ti in range(1, budget):
                        tv = top[ti]
                        if tv < min_g:
                            min_g = tv
                            min_idx = ti
            if s_top < need_cnt:
                tt0 = fail_tt.get(entry_uncov)
                if tt0 is None or entry_budget > tt0[0] or (entry_budget == tt0[0] and entry_rel.bit_count() > tt0[1].bit_count()):
                    if len(fail_tt) >= 200000:
                        fail_tt.clear()
                    fail_tt[entry_uncov] = (entry_budget, entry_rel)
                if uncovered != entry_uncov:
                    tt1 = fail_tt.get(uncovered)
                    if tt1 is None or budget > tt1[0] or (budget == tt1[0] and avail.bit_count() > tt1[1].bit_count()):
                        if len(fail_tt) >= 200000:
                            fail_tt.clear()
                        fail_tt[uncovered] = (budget, avail)
                return False

        p = uncovered
        ind_set = []
        while p:
            b = p & -p
            ind_set.append(b)
            p &= ~adj_bit[b]
        q_cnt = len(ind_set)
        if q_cnt >= 2:
            sum_i = 0
            excl = 0
            for b in ind_set:
                best_gb = 0
                best_rb = 0
                y = col_bit[b] & avail
                while y:
                    rb = y & -y
                    y ^= rb
                    if sz_of_bit[rb] <= best_gb:
                        break
                    g = (row_of_bit[rb] & uncovered).bit_count()
                    if g > best_gb:
                        best_gb = g
                        best_rb = rb
                sum_i += best_gb
                excl |= best_rb
            rem_need = need_cnt - sum_i
            if rem_need > 0:
                rem_b = budget - q_cnt
                hyb_fail = False
                if rem_b <= 0:
                    hyb_fail = True
                elif rem_b == 1:
                    found_one = False
                    x = avail & ~excl
                    while x:
                        rb = x & -x
                        x ^= rb
                        if sz_of_bit[rb] < rem_need:
                            break
                        if (row_of_bit[rb] & uncovered).bit_count() >= rem_need:
                            found_one = True
                            break
                    if not found_one:
                        hyb_fail = True
                else:
                    r_sum = 0
                    r_top = []
                    r_min = 41
                    r_idx = 0
                    x = avail & ~excl
                    while x and len(r_top) < rem_b:
                        rb = x & -x
                        x ^= rb
                        g = (row_of_bit[rb] & uncovered).bit_count()
                        r_sum += g
                        ic = len(r_top)
                        r_top.append(g)
                        if g < r_min:
                            r_min = g
                            r_idx = ic
                    if r_sum < rem_need:
                        while x:
                            rb = x & -x
                            x ^= rb
                            if sz_of_bit[rb] <= r_min:
                                break
                            g = (row_of_bit[rb] & uncovered).bit_count()
                            if g > r_min:
                                r_sum += g - r_min
                                if r_sum >= rem_need:
                                    break
                                r_top[r_idx] = g
                                r_min = r_top[0]
                                r_idx = 0
                                for ti in range(1, rem_b):
                                    tv = r_top[ti]
                                    if tv < r_min:
                                        r_min = tv
                                        r_idx = ti
                        if r_sum < rem_need:
                            hyb_fail = True
                if hyb_fail:
                    tt0 = fail_tt.get(entry_uncov)
                    if tt0 is None or entry_budget > tt0[0] or (entry_budget == tt0[0] and entry_rel.bit_count() > tt0[1].bit_count()):
                        if len(fail_tt) >= 200000:
                            fail_tt.clear()
                        fail_tt[entry_uncov] = (entry_budget, entry_rel)
                    if uncovered != entry_uncov:
                        tt1 = fail_tt.get(uncovered)
                        if tt1 is None or budget > tt1[0] or (budget == tt1[0] and avail.bit_count() > tt1[1].bit_count()):
                            if len(fail_tt) >= 200000:
                                fail_tt.clear()
                            fail_tt[uncovered] = (budget, avail)
                    return False

        # Step G: MRV branching + projected-dominance sibling skip + fail_tt update
        if best_deg == 2:
            rb1 = best_cands & -best_cands
            rb2 = best_cands ^ rb1
            p1 = row_of_bit[rb1] & uncovered
            p2 = row_of_bit[rb2] & uncovered
            if p2.bit_count() > p1.bit_count():
                rb1, rb2 = rb2, rb1
                p1, p2 = p2, p1
            avail1 = avail ^ rb1
            if dfs(uncovered ^ p1, avail1, budget - 1):
                return True
            if (p2 & ~p1) and dfs(uncovered ^ p2, avail1 ^ rb2, budget - 1):
                return True
        else:
            cands_list = []
            y = best_cands
            while y:
                rb = y & -y
                y ^= rb
                proj = row_of_bit[rb] & uncovered
                cands_list.append((proj.bit_count(), rb, proj))
            cands_list = sorted(cands_list, reverse=True)

            avail_cur = avail
            tried_projs = []
            for _, bit_s, proj in cands_list:
                avail_cur ^= bit_s
                dom_proj = False
                for p0 in tried_projs:
                    if (proj & p0) == proj:
                        dom_proj = True
                        break
                if dom_proj:
                    continue
                tried_projs.append(proj)
                if dfs(uncovered ^ proj, avail_cur, budget - 1):
                    return True

        tt0 = fail_tt.get(entry_uncov)
        if tt0 is None or entry_budget > tt0[0] or (entry_budget == tt0[0] and entry_rel.bit_count() > tt0[1].bit_count()):
            if len(fail_tt) >= 200000:
                fail_tt.clear()
            fail_tt[entry_uncov] = (entry_budget, entry_rel)
        if uncovered != entry_uncov:
            tt1 = fail_tt.get(uncovered)
            if tt1 is None or budget > tt1[0] or (budget == tt1[0] and avail.bit_count() > tt1[1].bit_count()):
                if len(fail_tt) >= 200000:
                    fail_tt.clear()
                fail_tt[uncovered] = (budget, avail)
        return False

    for budget in range(lb, ub):
        if dfs(full_comp, all_avail, budget):
            return budget
    return ub


def solve_instance(u_cnt: int, row_set: set[int], union_all: int) -> int:
    rem = (1 << u_cnt) - 1
    if union_all != rem:
        return -1
    if rem in row_set:
        return 1

    forced = 0
    rows = sorted(row_set, reverse=True)

    while True:
        if rem in rows:
            return forced + 1

        # 1. Bit-parallel unit-force
        while True:
            once = 0
            twice = 0
            for s in rows:
                twice |= once & s
                once |= s
            if (once & rem) != rem:
                return -1
            unique = rem & once & ~twice
            if not unique:
                break
            cov = 0
            for s in rows:
                if s & unique:
                    forced += 1
                    cov |= s
            rem &= ~cov
            if not rem:
                return forced
            proj = {s & rem for s in rows if s & rem}
            if rem in proj:
                return forced + 1
            rows = sorted(proj, reverse=True)

        # 2. 40-bit subset dominance
        rows = sorted(rows, key=int.bit_count, reverse=True)
        surv = []
        for a in rows:
            dom = False
            for b in surv:
                if (a & b) == a:
                    dom = True
                    break
            if not dom:
                surv.append(a)
        dropped_rows = len(surv) != len(rows)
        rows = surv
        if len(rows) == 1:
            return forced + 1 if rows[0] == rem else -1

        # 3. 64-bit element dominance
        col = {}
        x = rem
        while x:
            b = x & -x
            x ^= b
            col[b] = 0
        for i, s in enumerate(rows):
            bit_i = 1 << i
            x = s
            while x:
                b = x & -x
                x ^= b
                col[b] |= bit_i

        seen_cols = {}
        cleared_el = 0
        x = rem
        while x:
            b = x & -x
            x ^= b
            c = col[b]
            if not c:
                return -1
            if c in seen_cols:
                cleared_el |= b
            else:
                seen_cols[c] = b

        distinct_cols = sorted(seen_cols.items(), key=lambda kv: kv[0].bit_count())
        kept_c = []
        for c, b in distinct_cols:
            dom = False
            for kc in kept_c:
                if (kc & c) == kc:
                    dom = True
                    break
            if dom:
                cleared_el |= b
            else:
                kept_c.append(c)

        if cleared_el:
            rem &= ~cleared_el
            if not rem:
                return forced
            proj = {s & rem for s in rows if s & rem}
            if rem in proj:
                return forced + 1
            rows = sorted(proj, reverse=True)
            continue

        if dropped_rows:
            continue
        break

    # Bitwise connected-component splitting
    unvisited = rem
    total = forced
    while unvisited:
        seed = unvisited & -unvisited
        comp_el = seed
        frontier_el = seed
        comp_rows_mask = 0
        while frontier_el:
            new_rows = 0
            x = frontier_el
            while x:
                b = x & -x
                x ^= b
                new_rows |= col[b]
            new_rows &= ~comp_rows_mask
            if not new_rows:
                break
            comp_rows_mask |= new_rows
            next_el = 0
            y = new_rows
            while y:
                rb = y & -y
                y ^= rb
                next_el |= rows[rb.bit_length() - 1]
            frontier_el = next_el & ~comp_el
            comp_el |= frontier_el
        unvisited &= ~comp_el
        if comp_el == rem:
            total += solve_component(rem, rows, col)
        else:
            c_rows = []
            y = comp_rows_mask
            while y:
                rb = y & -y
                y ^= rb
                c_rows.append(rows[rb.bit_length() - 1])
            c_col = {}
            x = comp_el
            while x:
                b = x & -x
                x ^= b
                c_col[b] = 0
            for j, s in enumerate(c_rows):
                bit_j = 1 << j
                x = s
                while x:
                    b = x & -x
                    x ^= b
                    c_col[b] |= bit_j
            total += solve_component(comp_el, c_rows, c_col)
    return total


def solve_batch_bytes(data: bytes) -> bytes:
    nums = list(map(int, data.split()))
    if not nums:
        return b""
    t_cnt = nums[0]
    idx = 1
    answers = []
    for _ in range(t_cnt):
        u_cnt = nums[idx]
        m_cnt = nums[idx + 1]
        idx += 2
        row_set = set()
        union_all = 0
        for _ in range(m_cnt):
            k = nums[idx]
            idx += 1
            if k:
                s = 0
                end = idx + k
                while idx < end:
                    s |= 1 << nums[idx]
                    idx += 1
                row_set.add(s)
                union_all |= s
        answers.append(solve_instance(u_cnt, row_set, union_all))
    return ("\n".join(map(str, answers)) + "\n").encode("ascii")


def main() -> None:
    in_dir = os.environ.get("MAKEFUN_INPUT_DIR") or "/input"
    out_dir = os.environ.get("MAKEFUN_OUTPUT_DIR") or "/output"
    if os.path.isdir(in_dir):
        if not os.path.isdir(out_dir):
            os.makedirs(out_dir, exist_ok=True)
        for name in sorted(os.listdir(in_dir)):
            if name.endswith(".in"):
                in_path = os.path.join(in_dir, name)
                if os.path.isfile(in_path):
                    with open(in_path, "rb") as f:
                        data = f.read()
                    out_bytes = solve_batch_bytes(data)
                    out_path = os.path.join(out_dir, name[:-3] + ".out")
                    with open(out_path, "wb") as f:
                        f.write(out_bytes)
    elif "MAKEFUN_INPUT_DIR" not in os.environ and not os.path.isdir("/input"):
        data = sys.stdin.buffer.read()
        if data:
            sys.stdout.buffer.write(solve_batch_bytes(data))


if __name__ == "__main__":
    main()
