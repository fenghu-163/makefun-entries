import os

# Row-pattern bitmask solver with 1-limb Mersenne SWAR bottom-up pruning,
# lazy per-width/per-state frontier tables, R < C transposition, and inline
# last-row closure.
_SOLVERS = {}
_DIM_MAP = {b"4": 4, b"5": 5, b"6": 6, b"7": 7}


def _build_solver(width: int):
    # Tile codes: 0=EMPTY, 1=LR, 2=UD, 3=UL, 4=UR, 5=DL, 6=DR
    n_up = 1 << (width - 1)
    half_mask = n_up - 1
    w1 = width - 1
    rng_w = range(width)
    w2 = 2 * width
    w2_limit = width - 2
    can_transpose = width < 7

    # Uniform lane stride S chosen so max(cnt[u]) == n_up bits + 1 guard bit fit
    # and 1-limb Mersenne modulo extracts 8/16 bucket flags simultaneously in C.
    if width == 4:
        stride = 10
        g_off = 9
        mod_m = 511
    elif width == 5:
        stride = 18
        g_off = 17
        mod_m = 131071
    elif width == 6:
        stride = 35
        g_off = 34
        mod_m = 131071
    else:
        stride = 69
        g_off = 68
        mod_m = 131071

    # Iterative column expansion with 3-bit packed tiles and running up-parity
    cur0 = [(0, 0, 0, 0, 0)]
    cur1 = []
    for c in rng_w:
        bit = 1 << c
        sh3 = 3 * c
        nxt0 = []
        nxt1 = []
        a0 = nxt0.append
        a1 = nxt1.append
        not_last = c < w1
        for tp, um, dm, hm, par in cur0:
            a0((tp, um, dm, hm, par))
            a0((tp | (2 << sh3), um | bit, dm | bit, hm, par ^ 1))
            if not_last:
                nh = hm | bit
                a1((tp | (4 << sh3), um | bit, dm, nh, par ^ 1))
                a1((tp | (6 << sh3), um, dm | bit, nh, par))
        for tp, um, dm, hm, par in cur1:
            if not_last:
                a1((tp | (1 << sh3), um, dm, hm | bit, par))
            a0((tp | (3 << sh3), um | bit, dm, hm, par ^ 1))
            a0((tp | (5 << sh3), um, dm | bit, hm, par))
        cur0 = nxt0
        cur1 = nxt1

    buckets = [[] for _ in range(n_up)]
    for tp, um, dm, hm, par in cur0:
        if par == 0:
            buckets[um & half_mask].append((tp, um, dm, hm))

    up_cnt = [len(b) for b in buckets]
    up_base = [0] * n_up
    tot_pats = 0
    for u in range(n_up):
        up_base[u] = tot_pats
        tot_pats += up_cnt[u]

    h_nl_tbl = tuple(
        bytes(45 if (m >> c) & 1 else 46 for c in range(w1)) + b"\n"
        for m in range(1 << w1)
    )
    d_nl_tbl = tuple(
        bytes(124 if (m >> c) & 1 else 46 for c in rng_w) + b"\n"
        for m in range(1 << width)
    )
    if can_transpose:
        h_tr_tbl = tuple(
            bytes(124 if (m >> c) & 1 else 46 for c in range(w1))
            for m in range(1 << w1)
        )
        d_tr_tbl = tuple(
            bytes(45 if (m >> c) & 1 else 46 for c in rng_w)
            for m in range(1 << width)
        )
        pat_h_tr = [b""] * tot_pats
        pat_d_tr = [b""] * tot_pats
    else:
        pat_h_tr = None
        pat_d_tr = None

    all_mask = 0
    lane_fill = 0
    lane_carry = 0
    fill_lane = (1 << g_off) - 1
    mask_w = [0] * width
    mask_w_noud = [0] * width
    mask_b = [0] * width
    mask_b_noup = [0] * width
    mask_b_nodn = [0] * width
    ud_on = [0] * width
    dn_by_u = [0] * n_up

    u_lud = [None] * n_up
    u_lbup = [None] * n_up
    u_fm = [0] * n_up
    u_ud_on = [None] * n_up
    u_ud_off = [None] * n_up
    u_bup_off = [None] * n_up
    u_pat_ud = [None] * n_up
    u_pat_bdn = [None] * n_up
    u_pat_rmate = [None] * n_up
    u_pat_dn = [None] * n_up

    pat_h_nl = [b""] * tot_pats
    pat_d_nl = [b""] * tot_pats

    for u in range(n_up):
        b = buckets[u]
        cnt = len(b)
        sh = u * stride
        fm = (1 << cnt) - 1
        u_fm[u] = fm
        all_mask |= fm << sh
        lane_fill |= fill_lane << sh
        lane_carry |= 1 << (sh + g_off)

        lw = [0] * width
        lw_noud = [0] * width
        lb = [0] * width
        lb_noup = [0] * width
        lb_nodn = [0] * width
        lud = [0] * width
        lbup = [0] * width
        ldn = [0] * n_up

        p_ud = [0] * cnt
        p_bdn = [0] * cnt
        p_rmate = [None] * cnt
        p_dn = [0] * cnt
        base_g = up_base[u]

        for lpid, (tp, up_m, dn_m, h_m) in enumerate(b):
            lbit = 1 << lpid
            ldn[dn_m & half_mask] |= lbit
            p_dn[lpid] = dn_m
            gp = base_g + lpid
            pat_h_nl[gp] = h_nl_tbl[h_m]
            pat_d_nl[gp] = d_nl_tbl[dn_m]
            if can_transpose:
                pat_h_tr[gp] = h_tr_tbl[h_m]
                pat_d_tr[gp] = d_tr_tbl[dn_m]

            ud_m = 0
            bdn_m = 0
            rmate = [-1] * w2
            start = -1
            t_cur = tp
            prev_t = 0
            for c in rng_w:
                t = t_cur & 7
                t_cur >>= 3
                if t == 2:
                    ud_m |= 1 << c
                    lud[c] |= lbit
                    lw[c] |= lbit
                    wc = width + c
                    rmate[c] = wc
                    rmate[wc] = c
                elif t == 1:
                    if not (prev_t == 1 and (t_cur & 7) == 1):
                        lw[c] |= lbit
                        lw_noud[c] |= lbit
                elif t == 3:
                    lbup[c] |= lbit
                    if c >= 2 and prev_t == 1:
                        lb[c] |= lbit
                        lb_nodn[c] |= lbit
                    rmate[start] = c
                    rmate[c] = start
                    start = -1
                elif t == 4:
                    lbup[c] |= lbit
                    if c < w2_limit and (t_cur & 7) == 1:
                        lb[c] |= lbit
                        lb_nodn[c] |= lbit
                    start = c
                elif t == 5:
                    bdn_m |= 1 << c
                    if c >= 2 and prev_t == 1:
                        lb[c] |= lbit
                        lb_noup[c] |= lbit
                    wc = width + c
                    rmate[start] = wc
                    rmate[wc] = start
                    start = -1
                elif t == 6:
                    bdn_m |= 1 << c
                    if c < w2_limit and (t_cur & 7) == 1:
                        lb[c] |= lbit
                        lb_noup[c] |= lbit
                    start = width + c
                prev_t = t

            p_ud[lpid] = ud_m
            p_bdn[lpid] = bdn_m
            p_rmate[lpid] = rmate

        for c in rng_w:
            if lw[c]:
                mask_w[c] |= lw[c] << sh
            if lw_noud[c]:
                mask_w_noud[c] |= lw_noud[c] << sh
            if lb[c]:
                mask_b[c] |= lb[c] << sh
            if lb_noup[c]:
                mask_b_noup[c] |= lb_noup[c] << sh
            if lb_nodn[c]:
                mask_b_nodn[c] |= lb_nodn[c] << sh
            if lud[c]:
                ud_on[c] |= lud[c] << sh
        for d in range(n_up):
            if ldn[d]:
                dn_by_u[d] |= ldn[d] << sh

        u_lud[u] = lud
        u_lbup[u] = lbup
        u_pat_ud[u] = tuple(p_ud)
        u_pat_bdn[u] = tuple(p_bdn)
        u_pat_rmate[u] = p_rmate
        u_pat_dn[u] = p_dn

    up_zero_mask = (1 << up_cnt[0]) - 1
    dn_zero_mask = dn_by_u[0]

    # Build 8-bit chunk tables for zero-loop bottom-up dn filtering
    n_chunks = n_up >> 3
    dn_chunks = []
    for k in range(n_chunks):
        tbl_c = [0] * 256
        base_u = k << 3
        for m in range(1, 256):
            lsb = m & -m
            tbl_c[m] = tbl_c[m ^ lsb] | dn_by_u[base_u + lsb.bit_length() - 1]
        dn_chunks.append(tuple(tbl_c))

    # Build 2^width static-deduction tables
    n_col_m = 1 << width
    ud_on_m = [all_mask] * n_col_m
    b_nodn_m = [all_mask] * n_col_m
    b_noup_m = [all_mask] * n_col_m
    w_noud_m = [all_mask] * n_col_m
    for m in range(1, n_col_m):
        lsb = m & -m
        prev = m ^ lsb
        c = lsb.bit_length() - 1
        ud_on_m[m] = ud_on_m[prev] & ud_on[c]
        b_nodn_m[m] = b_nodn_m[prev] & mask_b_nodn[c]
        b_noup_m[m] = b_noup_m[prev] & mask_b_noup[c]
        w_noud_m[m] = w_noud_m[prev] & mask_w_noud[c]
    ud_on_m = tuple(ud_on_m)
    b_nodn_m = tuple(b_nodn_m)
    b_noup_m = tuple(b_noup_m)
    w_noud_m = tuple(w_noud_m)

    # Generate non-crossing pair frontier states with packed 3-bit integer keys
    empty_key = 0
    for c in rng_w:
        empty_key |= 7 << (3 * c)

    states = []
    state_u = []
    state_up_m = []
    state_id = {}
    cur = [-1] * width

    def gen_states(c: int, stk: list, mask: int, key: int) -> None:
        if c == width:
            if not stk:
                state_id[key] = len(states)
                states.append(tuple(cur))
                state_up_m.append(mask)
                state_u.append(mask & half_mask)
            return
        gen_states(c + 1, stk, mask, key)
        if len(stk) + 1 <= w1 - c:
            stk.append(c)
            gen_states(c + 1, stk, mask | (1 << c), key)
            stk.pop()
        if stk:
            p = stk.pop()
            cur[p] = c
            cur[c] = p
            nkey = (key ^ ((7 ^ c) << (3 * p))) ^ ((7 ^ p) << (3 * c))
            gen_states(c + 1, stk, mask | (1 << c), nkey)
            cur[p] = -1
            cur[c] = -1
            stk.append(p)

    gen_states(0, [], 0, empty_key)
    closed_id = len(states)

    state_shift = tuple(u * stride for u in state_u)
    state_base = tuple(up_base[u] for u in state_u)
    state_close_mask = [-1] * closed_id
    state_meta = [None] * closed_id

    def _build_state(s: int):
        pair = states[s]
        u = state_u[s]
        up_m = state_up_m[s]
        cnt = up_cnt[u]
        rmates = u_pat_rmate[u]
        dns = u_pat_dn[u]
        omask = 0
        cmask = 0
        nxt_arr = [-1] * cnt
        for lpid in range(cnt):
            rmate = rmates[lpid]
            dn_m = dns[lpid]
            if dn_m:
                visited_top = 0
                nkey = empty_key
                rem_dn = dn_m
                while rem_dn:
                    lb = rem_dn & -rem_dn
                    rem_dn ^= lb
                    c = lb.bit_length() - 1
                    nxt = rmate[width + c]
                    while nxt < width:
                        visited_top |= 1 << nxt
                        opp = pair[nxt]
                        visited_top |= 1 << opp
                        nxt = rmate[opp]
                    c2 = nxt - width
                    rem_dn ^= 1 << c2
                    nkey = (nkey ^ ((7 ^ c2) << (3 * c))) ^ ((7 ^ c) << (3 * c2))
                if visited_top == up_m:
                    omask |= 1 << lpid
                    nxt_arr[lpid] = state_id[nkey]
            else:
                if up_m == 0:
                    omask |= 1 << lpid
                    nxt_arr[lpid] = 0
                else:
                    first = (up_m & -up_m).bit_length() - 1
                    cyc = 0
                    node = first
                    while not (cyc & (1 << node)):
                        cyc |= 1 << node
                        opp = pair[node]
                        cyc |= 1 << opp
                        node = rmate[opp]
                    if cyc == up_m:
                        cmask |= 1 << lpid
                        nxt_arr[lpid] = closed_id
        d_on = u_ud_on[u]
        if d_on is None:
            fm = u_fm[u]
            lud = u_lud[u]
            lbup = u_lbup[u]
            d_on = {0: fm}
            d_off = {0: fm}
            d_boff = {0: fm}
            for c in rng_w:
                cb = 1 << c
                d_on[cb] = lud[c]
                d_off[cb] = fm ^ lud[c]
                d_boff[cb] = fm ^ lbup[c]
            u_ud_on[u] = d_on
            u_ud_off[u] = d_off
            u_bup_off[u] = d_boff
        else:
            d_off = u_ud_off[u]
            d_boff = u_bup_off[u]

        state_close_mask[s] = cmask
        meta = (
            state_shift[s],
            omask,
            cmask,
            omask | cmask,
            up_m,
            state_base[s],
            tuple(nxt_arr),
            u_pat_ud[u],
            u_pat_bdn[u],
            d_on,
            d_off,
            d_boff,
        )
        state_meta[s] = meta
        return meta

    meta0 = _build_state(0)
    s0_open = meta0[1]
    s0_next = meta0[6]

    pat_h_nl_get = tuple(pat_h_nl).__getitem__
    pat_d_nl_get = tuple(pat_d_nl).__getitem__
    if can_transpose:
        pat_h_tr_get = tuple(pat_h_tr).__getitem__
        pat_d_tr_get = tuple(pat_d_tr).__getitem__
    else:
        pat_h_tr_get = None
        pat_d_tr_get = None

    empty_entry = (
        0, 0, 0,
        up_zero_mask, all_mask, all_mask, all_mask, dn_zero_mask, all_mask,
    )
    row_cache = {b"." * width: empty_entry}
    row_cache_t = {(46,) * width: empty_entry} if can_transpose else None

    if width == 4:
        dn0 = dn_chunks[0]
    elif width == 5:
        dn0, dn1 = dn_chunks
    elif width == 6:
        dn0, dn1, dn2, dn3 = dn_chunks
        h_sh = 16 * stride
        h_mask = (1 << h_sh) - 1
    else:
        dn0, dn1, dn2, dn3, dn4, dn5, dn6, dn7 = dn_chunks
        q_sh = 16 * stride
        q2_sh = 32 * stride
        q3_sh = 48 * stride
        q_mask = (1 << q_sh) - 1

    row_w = [0] * 7
    row_b = [0] * 7
    row_pw = [0] * 7
    row_cand = [0] * 7
    chosen = [0] * 7

    def _parse_seq(ln):
        rw = 0
        rb = 0
        c_mid = all_mask
        c_wn = all_mask
        c_bnu = all_mask
        c_bnd = all_mask
        for c in rng_w:
            ch = ln[c]
            if ch == 87:
                rw |= 1 << c
                c_mid &= mask_w[c]
                c_wn &= mask_w_noud[c]
                c_bnu &= mask_w[c]
                c_bnd &= mask_w[c]
            elif ch == 66:
                rb |= 1 << c
                c_mid &= mask_b[c]
                c_wn &= mask_b[c]
                c_bnu &= mask_b_noup[c]
                c_bnd &= mask_b_nodn[c]
        return (
            rw,
            rb,
            rw | rb,
            c_wn & c_bnu & up_zero_mask,
            c_bnu,
            c_mid,
            c_bnd,
            c_wn & c_bnd & dn_zero_mask,
            ud_on_m[rb],
        )

    def _fill_sub(d: dict, mask: int) -> int:
        lsb = mask & -mask
        prev = mask ^ lsb
        try:
            v = d[prev]
        except KeyError:
            v = _fill_sub(d, prev)
        res = v & d[lsb]
        d[mask] = res
        return res

    h_sz_ref = 0
    hm1_ref = 0
    hm2_ref = 0
    last_p_ref = 0
    c_hm1_ref = 0
    dead = set()
    dead_add = dead.add
    dead_clear = dead.clear

    def dfs(r: int, state: int, prev_ud: int, req_ud: int, forb_ud: int) -> bool:
        meta = state_meta[state]
        if meta is None:
            meta = _build_state(state)
        sh, om, cm_s, om_cm, up_m, base, nxt_arr, p_ud, p_bdn, d_on, d_off, d_boff = meta

        ge_lp = r >= last_p_ref
        m = (row_cand[r] >> sh) & (om_cm if ge_lp else om)
        if not m:
            return False

        if req_ud:
            try:
                m &= d_on[req_ud]
            except KeyError:
                m &= _fill_sub(d_on, req_ud)
            if not m:
                return False
        if forb_ud:
            try:
                m &= d_off[forb_ud]
            except KeyError:
                m &= _fill_sub(d_off, forb_ud)
            if not m:
                return False
        rb = row_b[r]
        if rb and r > 1:
            bb = rb & ~prev_ud & up_m
            if bb:
                try:
                    m &= d_boff[bb]
                except KeyError:
                    m &= _fill_sub(d_boff, bb)
                if not m:
                    return False

        if ge_lp and cm_s:
            c_hit = m & cm_s
            if c_hit:
                chosen[r] = base + (c_hit & -c_hit).bit_length() - 1
                for rr in range(r + 1, h_sz_ref):
                    chosen[rr] = 0
                return True
            m &= om
            if not m:
                return False

        # Inline last-row closure at r == hm2 (exact: hm2 has B->nodn, hm1 has dn=0,
        # and setup already enforced row_cand[hm2] &= ud_on_m[row_b[hm1]]).
        if r == hm2_ref:
            c_last = c_hm1_ref
            while m:
                lsb = m & -m
                m ^= lsb
                lpid = lsb.bit_length() - 1
                ns = nxt_arr[lpid]
                ncm = state_close_mask[ns]
                if ncm < 0:
                    ncm = _build_state(ns)[2]
                if ncm:
                    hit = (c_last >> state_shift[ns]) & ncm
                    if hit:
                        chosen[r] = base + lpid
                        chosen[hm1_ref] = state_base[ns] + (hit & -hit).bit_length() - 1
                        return True
            return False

        if dead:
            key = ((((r << 7) | state) << 7 | prev_ud) << 7 | req_ud) << 7 | forb_ud
            if key in dead:
                return False

        rw_prev = prev_ud & row_w[r]
        nr = r + 1
        nr_pw = row_pw[nr]

        if rb and r > 1:
            while m:
                lsb = m & -m
                m ^= lsb
                lpid = lsb.bit_length() - 1
                cur_ud = p_ud[lpid]
                if dfs(nr, nxt_arr[lpid], cur_ud & nr_pw, rb & p_bdn[lpid], rw_prev & cur_ud):
                    chosen[r] = base + lpid
                    return True
        elif rw_prev:
            while m:
                lsb = m & -m
                m ^= lsb
                lpid = lsb.bit_length() - 1
                cur_ud = p_ud[lpid]
                if dfs(nr, nxt_arr[lpid], cur_ud & nr_pw, 0, rw_prev & cur_ud):
                    chosen[r] = base + lpid
                    return True
        elif nr_pw:
            while m:
                lsb = m & -m
                m ^= lsb
                lpid = lsb.bit_length() - 1
                if dfs(nr, nxt_arr[lpid], p_ud[lpid] & nr_pw, 0, 0):
                    chosen[r] = base + lpid
                    return True
        else:
            while m:
                lsb = m & -m
                m ^= lsb
                lpid = lsb.bit_length() - 1
                if dfs(nr, nxt_arr[lpid], 0, 0, 0):
                    chosen[r] = base + lpid
                    return True

        dead_add(((((r << 7) | state) << 7 | prev_ud) << 7 | req_ud) << 7 | forb_ud)
        return False

    def solve_one(h_sz: int, lines, transposed: bool, out_append, out_extend) -> None:
        nonlocal h_sz_ref, hm1_ref, hm2_ref, last_p_ref, c_hm1_ref
        hm1 = h_sz - 1
        hm2 = h_sz - 2
        h_sz_ref = h_sz
        hm1_ref = hm1
        hm2_ref = hm2

        if transposed:
            seq = tuple(zip(*lines))
            rc = row_cache_t
        else:
            seq = lines
            rc = row_cache

        last_p = -1
        s0 = seq[0]
        try:
            e0 = rc[s0]
        except KeyError:
            e0 = _parse_seq(s0)
            rc[s0] = e0
        rw0, rb0, rpw0 = e0[0], e0[1], e0[2]
        row_w[0] = rw0
        row_b[0] = rb0
        row_pw[0] = rpw0
        if rpw0:
            last_p = 0
        row_cand[0] = e0[3]

        s1 = seq[1]
        try:
            e1 = rc[s1]
        except KeyError:
            e1 = _parse_seq(s1)
            rc[s1] = e1
        rw1, rb1, rpw1 = e1[0], e1[1], e1[2]
        row_w[1] = rw1
        row_b[1] = rb1
        row_pw[1] = rpw1
        if rpw1:
            last_p = 1
        c1 = e1[4] & e0[8]
        bb = rb0 & rb1
        if bb:
            row_cand[0] &= b_nodn_m[bb]
            c1 &= b_noup_m[bb]
        row_cand[1] = c1

        prev_b = rb1
        prev2_w = rw0
        prev_w = rw1
        for r in range(2, hm2):
            sr = seq[r]
            try:
                er = rc[sr]
            except KeyError:
                er = _parse_seq(sr)
                rc[sr] = er
            rw, rb, rpw = er[0], er[1], er[2]
            row_w[r] = rw
            row_b[r] = rb
            row_pw[r] = rpw
            if rpw:
                last_p = r
            cr = er[5]
            bb = prev_b & rb
            if bb:
                row_cand[r - 1] &= b_nodn_m[bb]
                cr &= b_noup_m[bb]
            www = prev2_w & prev_w & rw
            if www:
                row_cand[r - 1] &= w_noud_m[www]
            row_cand[r] = cr
            prev_b = rb
            prev2_w = prev_w
            prev_w = rw

        sh2 = seq[hm2]
        try:
            eh2 = rc[sh2]
        except KeyError:
            eh2 = _parse_seq(sh2)
            rc[sh2] = eh2
        rwh2, rbh2, rpwh2 = eh2[0], eh2[1], eh2[2]
        row_w[hm2] = rwh2
        row_b[hm2] = rbh2
        row_pw[hm2] = rpwh2
        if rpwh2:
            last_p = hm2
        ch2 = eh2[6]
        bb = prev_b & rbh2
        if bb:
            row_cand[hm2 - 1] &= b_nodn_m[bb]
            ch2 &= b_noup_m[bb]
        www = prev2_w & prev_w & rwh2
        if www:
            row_cand[hm2 - 1] &= w_noud_m[www]
        row_cand[hm2] = ch2

        sh1 = seq[hm1]
        try:
            eh1 = rc[sh1]
        except KeyError:
            eh1 = _parse_seq(sh1)
            rc[sh1] = eh1
        rwh1, rbh1, rpwh1 = eh1[0], eh1[1], eh1[2]
        row_w[hm1] = rwh1
        row_b[hm1] = rbh1
        row_pw[hm1] = rpwh1
        if rpwh1:
            last_p = hm1
        ch1 = eh1[7]
        bb = rbh2 & rbh1
        if bb:
            row_cand[hm2] &= b_nodn_m[bb]
            ch1 &= b_noup_m[bb]
        www = prev_w & rwh2 & rwh1
        if www:
            row_cand[hm2] &= w_noud_m[www]
        row_cand[hm1] = ch1

        if rb1:
            row_cand[2] &= e1[8]
        if rbh2:
            row_cand[hm2 - 1] &= eh2[8]
        if rbh1:
            row_cand[hm2] &= eh1[8]

        # Single bottom-up 1-limb Mersenne SWAR pruning pass
        if width == 4:
            for r in range(hm1, 0, -1):
                c_r = row_cand[r]
                if c_r != all_mask:
                    nz = (c_r + lane_fill) & lane_carry
                    if nz != lane_carry:
                        row_cand[r - 1] &= dn0[nz % mod_m]
        elif width == 5:
            for r in range(hm1, 0, -1):
                c_r = row_cand[r]
                if c_r != all_mask:
                    nz = (c_r + lane_fill) & lane_carry
                    if nz != lane_carry:
                        av = nz % mod_m
                        row_cand[r - 1] &= dn0[av & 255] | dn1[av >> 8]
        elif width == 6:
            for r in range(hm1, 0, -1):
                c_r = row_cand[r]
                if c_r != all_mask:
                    nz = (c_r + lane_fill) & lane_carry
                    if nz != lane_carry:
                        h0 = (nz & h_mask) % mod_m
                        h1 = (nz >> h_sh) % mod_m
                        keep = 0
                        if h0:
                            keep = dn0[h0 & 255] | dn1[h0 >> 8]
                        if h1:
                            keep |= dn2[h1 & 255] | dn3[h1 >> 8]
                        row_cand[r - 1] &= keep
        else:
            for r in range(hm1, 0, -1):
                c_r = row_cand[r]
                if c_r != all_mask:
                    nz = (c_r + lane_fill) & lane_carry
                    if nz != lane_carry:
                        q0 = (nz & q_mask) % mod_m
                        q1 = ((nz >> q_sh) & q_mask) % mod_m
                        q2 = ((nz >> q2_sh) & q_mask) % mod_m
                        q3 = (nz >> q3_sh) % mod_m
                        keep = 0
                        if q0:
                            keep = dn0[q0 & 255] | dn1[q0 >> 8]
                        if q1:
                            keep |= dn2[q1 & 255] | dn3[q1 >> 8]
                        if q2:
                            keep |= dn4[q2 & 255] | dn5[q2 >> 8]
                        if q3:
                            keep |= dn6[q3 & 255] | dn7[q3 >> 8]
                        row_cand[r - 1] &= keep

        last_p_ref = last_p
        c_hm1_ref = row_cand[hm1]
        if dead:
            dead_clear()

        m0 = row_cand[0] & s0_open
        while m0:
            lsb = m0 & -m0
            m0 ^= lsb
            lpid = lsb.bit_length() - 1
            if dfs(1, s0_next[lpid], 0, 0, 0):
                chosen[0] = lpid
                break

        if not transposed:
            out_extend(map(pat_h_nl_get, chosen[:h_sz]))
            out_extend(map(pat_d_nl_get, chosen[:hm1]))
        else:
            out_append(
                b"\n".join(map(bytes, zip(*map(pat_d_tr_get, chosen[:hm1]))))
                + b"\n"
                + b"\n".join(map(bytes, zip(*map(pat_h_tr_get, chosen[:h_sz]))))
                + b"\n"
            )

    _SOLVERS[width] = solve_one
    return solve_one


_T_MAP = {str(k).encode("ascii"): k for k in range(1, 65)}


def solve_stream(data: bytes) -> bytes:
    if not data:
        return b""
    tokens = data.split()
    n_tok = len(tokens)
    idx = 0
    out_chunks = []
    out_append = out_chunks.append
    out_extend = out_chunks.extend
    solvers = _SOLVERS
    dim_map = _DIM_MAP
    t_map = _T_MAP

    while idx < n_tok:
        tok = tokens[idx]
        try:
            t_count = t_map[tok]
        except KeyError:
            t_count = int(tok)
        idx += 1
        for _ in range(t_count):
            r_sz = dim_map[tokens[idx]]
            c_sz = dim_map[tokens[idx + 1]]
            idx += 2
            grid_rows = tokens[idx : idx + r_sz]
            idx += r_sz

            if r_sz < c_sz:
                try:
                    solver = solvers[r_sz]
                except KeyError:
                    solver = _build_solver(r_sz)
                solver(c_sz, grid_rows, True, out_append, out_extend)
            else:
                try:
                    solver = solvers[c_sz]
                except KeyError:
                    solver = _build_solver(c_sz)
                solver(r_sz, grid_rows, False, out_append, out_extend)

    return b"".join(out_chunks)


def main() -> None:
    in_dir = os.environ.get("MAKEFUN_INPUT_DIR") or "/input"
    out_dir = os.environ.get("MAKEFUN_OUTPUT_DIR") or "/output"
    if os.path.isdir(in_dir):
        os.makedirs(out_dir, exist_ok=True)
        o_bin = getattr(os, "O_BINARY", 0)
        rd_flags = os.O_RDONLY | o_bin
        wr_flags = os.O_WRONLY | os.O_CREAT | os.O_TRUNC | o_bin
        for name in sorted(os.listdir(in_dir)):
            if not name.endswith(".in"):
                continue
            fd = os.open(os.path.join(in_dir, name), rd_flags)
            try:
                sz = os.fstat(fd).st_size
                if sz > 0:
                    data = os.read(fd, sz)
                    if len(data) < sz:
                        parts = [data]
                        rem = sz - len(data)
                        while rem > 0:
                            chunk = os.read(fd, rem)
                            if not chunk:
                                break
                            parts.append(chunk)
                            rem -= len(chunk)
                        data = b"".join(parts)
                else:
                    parts = []
                    while True:
                        chunk = os.read(fd, 65536)
                        if not chunk:
                            break
                        parts.append(chunk)
                    data = b"".join(parts)
            finally:
                os.close(fd)
            out_data = solve_stream(data)
            ofd = os.open(os.path.join(out_dir, name[:-3] + ".out"), wr_flags, 0o666)
            try:
                n_out = len(out_data)
                pos = os.write(ofd, out_data)
                if pos < n_out:
                    view = memoryview(out_data)
                    while pos < n_out:
                        pos += os.write(ofd, view[pos:])
            finally:
                os.close(ofd)
    else:
        import sys
        data = sys.stdin.buffer.read()
        sys.stdout.buffer.write(solve_stream(data))


if __name__ == "__main__":
    main()
