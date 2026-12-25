import os

_O_BINARY = getattr(os, "O_BINARY", 0)
_BITS = tuple(1 << i for i in range(64))


def _read_all(path):
    fd = os.open(path, os.O_RDONLY | _O_BINARY)
    try:
        chunks = []
        while True:
            chunk = os.read(fd, 1048576)
            if not chunk:
                break
            chunks.append(chunk)
    finally:
        os.close(fd)
    return chunks[0] if len(chunks) == 1 else b"".join(chunks)


def _write_all(path, payload):
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC | _O_BINARY, 0o644)
    try:
        mv = memoryview(payload)
        written = 0
        total = len(mv)
        while written < total:
            n = os.write(fd, mv[written:])
            if n <= 0:
                raise OSError("short write")
            written += n
    finally:
        os.close(fd)


def _solve_component(rem, comp_subs):
    subs = sorted(comp_subs, reverse=True)
    subs = sorted(subs, key=int.bit_count, reverse=True)
    bcs = [s.bit_count() for s in subs]
    rem_cnt = rem.bit_count()
    n_subs = len(subs)
    max_sub = bcs[0]

    if max_sub == rem_cnt:
        return 1

    if n_subs >= 2 and max_sub + bcs[1] >= rem_cnt:
        for i in range(n_subs - 1):
            need_sz = rem_cnt - bcs[i]
            if bcs[i + 1] < need_sz:
                break
            diff = rem ^ subs[i]
            for j in range(i + 1, n_subs):
                if bcs[j] < need_sz:
                    break
                if (subs[j] & diff) == diff:
                    return 2

    if n_subs == 3:
        return 3

    bits = _BITS
    all_avail = (1 << n_subs) - 1
    elem_cov = {}
    elem_subs_tmp = {}
    elem_reach = {}
    c = rem
    while c:
        b = c & -c
        c ^= b
        elem_cov[b] = 0
        elem_subs_tmp[b] = []
        elem_reach[b] = b

    sub_masks = {}
    for i, s in enumerate(subs):
        sb = bits[i]
        sub_masks[sb] = s
        pair = (s, sb)
        c = s
        while c:
            b = c & -c
            c ^= b
            elem_cov[b] |= sb
            elem_subs_tmp[b].append(pair)
            elem_reach[b] |= s
    elem_subs = {b: tuple(v) for b, v in elem_subs_tmp.items()}

    acc = 0
    lb = 0
    for p in bcs:
        acc += p
        lb += 1
        if acc >= rem_cnt:
            break
    if lb < 3:
        lb = 3

    p = 0
    cand = rem
    while cand:
        b = cand & -cand
        p += 1
        cand &= ~elem_reach[b]
    if p > lb:
        lb = p

    p = 0
    cand = rem
    while cand:
        best_b = 0
        best_rc = 65
        tc = cand
        while tc:
            b = tc & -tc
            tc ^= b
            rc = (elem_reach[b] & cand).bit_count()
            if rc < best_rc:
                best_rc = rc
                best_b = b
        p += 1
        cand &= ~elem_reach[best_b]
    if p > lb:
        lb = p

    def can_cover_2(r, a, max_g):
        if r.bit_count() > max_g + max_g:
            return False
        b1 = 0
        best_d = 65
        tc = r
        while tc:
            b = tc & -tc
            tc ^= b
            d = (elem_cov[b] & a).bit_count()
            if d == 0:
                return False
            if d < best_d:
                best_d = d
                b1 = b
                if d == 1:
                    break
        a1 = a
        for s1, sb1 in elem_subs[b1]:
            if a1 & sb1:
                need = r & ~s1
                if not need:
                    return True
                a1 ^= sb1
                if need.bit_count() <= max_g:
                    common = a1
                    t = need
                    while t:
                        b = t & -t
                        t ^= b
                        common &= elem_cov[b]
                        if not common:
                            break
                    else:
                        return True
        return False

    r = rem & ~subs[0]
    a = all_avail ^ 1
    used = 1
    while r:
        r_cnt = r.bit_count()
        best_g = 0
        best_sm = 0
        best_sb = 0
        ca = a
        while ca:
            sb = ca & -ca
            ca ^= sb
            sm = sub_masks[sb]
            g = (sm & r).bit_count()
            if g == 0:
                a ^= sb
            else:
                if g == r_cnt:
                    used += 1
                    r = 0
                    break
                if g > best_g:
                    best_g = g
                    best_sm = sm
                    best_sb = sb
        else:
            if can_cover_2(r, a, best_g):
                used += 2
                break
            r &= ~best_sm
            a ^= best_sb
            used += 1
    ub = used
    if ub <= lb:
        return ub

    best_b0 = 0
    best_d0 = 65
    tc = rem
    while tc:
        b = tc & -tc
        tc ^= b
        d = elem_cov[b].bit_count()
        if d < best_d0:
            best_d0 = d
            best_b0 = b
    s0, sb0 = elem_subs[best_b0][0]
    r = rem & ~s0
    a = all_avail ^ sb0
    used = 1
    while r and used + 1 < ub:
        r_cnt = r.bit_count()
        max_g = 0
        ca = a
        while ca:
            sb = ca & -ca
            ca ^= sb
            g = (sub_masks[sb] & r).bit_count()
            if g == 0:
                a ^= sb
            else:
                if g == r_cnt:
                    ub = used + 1
                    r = 0
                    break
                if g > max_g:
                    max_g = g
        if not r:
            break
        if used + 2 < ub and can_cover_2(r, a, max_g):
            ub = used + 2
            break
        best_b = 0
        best_d = 65
        tc = r
        while tc:
            b = tc & -tc
            tc ^= b
            d = (elem_cov[b] & a).bit_count()
            if d < best_d:
                best_d = d
                best_b = b
                if d == 1:
                    break
        if best_d == 1:
            sb = elem_cov[best_b] & a
            r &= ~sub_masks[sb]
            a ^= sb
            used += 1
            continue
        best_g = 0
        best_sm = 0
        best_sb = 0
        for sm, sb in elem_subs[best_b]:
            if a & sb:
                g = (sm & r).bit_count()
                if g > best_g:
                    best_g = g
                    best_sm = sm
                    best_sb = sb
        r &= ~best_sm
        a ^= best_sb
        used += 1
    if not r and used < ub:
        ub = used
    if ub <= lb:
        return ub

    def dfs(rem, avail, budget):
        ec = elem_cov
        es = elem_subs
        er = elem_reach
        sm_map = sub_masks
        ms = max_sub

        while True:
            rem_cnt = rem.bit_count()
            if rem_cnt > budget * ms:
                return False

            if budget == 1:
                common = avail
                t = rem
                while t:
                    b = t & -t
                    t ^= b
                    common &= ec[b]
                    if not common:
                        return False
                return True

            if budget == 2:
                b1 = 0
                best_d = 65
                forced_sb = 0
                cand = rem
                while cand:
                    b = cand & -cand
                    cand ^= b
                    cm = ec[b] & avail
                    if not cm:
                        return False
                    if not (cm & (cm - 1)):
                        forced_sb |= cm
                    else:
                        d = cm.bit_count()
                        if d < best_d:
                            best_d = d
                            b1 = b
                if forced_sb:
                    fc = forced_sb.bit_count()
                    if fc > 2:
                        return False
                    avail ^= forced_sb
                    t = forced_sb
                    while t:
                        sb = t & -t
                        t ^= sb
                        rem &= ~sm_map[sb]
                    if not rem:
                        return True
                    if fc == 2:
                        return False
                    common = avail
                    t = rem
                    while t:
                        b = t & -t
                        t ^= b
                        common &= ec[b]
                        if not common:
                            return False
                    return True
                a1 = avail
                for s1, sb1 in es[b1]:
                    if a1 & sb1:
                        need = rem & ~s1
                        if not need:
                            return True
                        a1 ^= sb1
                        if need.bit_count() <= ms:
                            common = a1
                            t = need
                            while t:
                                b = t & -t
                                t ^= b
                                common &= ec[b]
                                if not common:
                                    break
                            else:
                                return True
                return False

            pack = 0
            cand = rem
            while cand:
                pack += 1
                if pack > budget:
                    return False
                b = cand & -cand
                cand &= ~er[b]

            best_b = 0
            best_d = 65
            best_cm = 0
            forced_sb = 0
            cand = rem
            while cand:
                b = cand & -cand
                cand ^= b
                cm = ec[b] & avail
                if not cm:
                    return False
                if not (cm & (cm - 1)):
                    forced_sb |= cm
                else:
                    d = cm.bit_count()
                    if d < best_d:
                        best_d = d
                        best_b = b
                        best_cm = cm
            if forced_sb:
                fc = forced_sb.bit_count()
                if fc > budget:
                    return False
                avail ^= forced_sb
                budget -= fc
                t = forced_sb
                while t:
                    sb = t & -t
                    t ^= sb
                    rem &= ~sm_map[sb]
                if not rem:
                    return True
                if budget == 0:
                    return False
                continue

            if best_b != (rem & -rem):
                pack2 = 1
                cand = rem & ~er[best_b]
                while cand:
                    pack2 += 1
                    if pack2 > budget:
                        return False
                    b = cand & -cand
                    cand &= ~er[b]

            need_gains = budget >= 5
            gains = [] if need_gains else None
            moves = []
            max1 = 0
            max2 = 0
            max3 = 0
            max4 = 0
            live_cnt = 0
            min_g = 65
            max_me_g = 0
            ca = avail
            while ca:
                sb = ca & -ca
                ca ^= sb
                sm = sm_map[sb]
                g = (sm & rem).bit_count()
                if g == 0:
                    avail ^= sb
                else:
                    if g == rem_cnt:
                        return True
                    live_cnt += 1
                    if need_gains:
                        gains.append(g)
                    if g > max4:
                        if g > max1:
                            max4 = max3
                            max3 = max2
                            max2 = max1
                            max1 = g
                        elif g > max2:
                            max4 = max3
                            max3 = max2
                            max2 = g
                        elif g > max3:
                            max4 = max3
                            max3 = g
                        else:
                            max4 = g
                    if g < min_g:
                        min_g = g
                    if best_cm & sb:
                        moves.append((g, sm, sb))
                        if g > max_me_g:
                            max_me_g = g

            if live_cnt <= budget:
                return True
            if max1 + (budget - 1) * max2 < rem_cnt:
                return False
            if max_me_g + (budget - 1) * max1 < rem_cnt:
                return False

            if budget == 3:
                prev_sum = max1 + max2
                last_g = max3
            elif budget == 4:
                prev_sum = max1 + max2 + max3
                last_g = max4
            else:
                gains = sorted(gains, reverse=True)
                prev_sum = sum(gains[:budget - 1])
                last_g = gains[budget - 1]
            if prev_sum + (max_me_g if max_me_g < last_g else last_g) < rem_cnt:
                return False

            min_req = rem_cnt - prev_sum
            if min_g < min_req:
                ca = avail
                while ca:
                    sb = ca & -ca
                    ca ^= sb
                    if (sm_map[sb] & rem).bit_count() < min_req:
                        avail ^= sb
                continue

            forb = best_cm
            pack_d = 1
            cand = rem ^ best_b
            while cand:
                b = cand & -cand
                cand ^= b
                cm = ec[b] & avail
                if not (cm & forb):
                    forb |= cm
                    pack_d += 1
                    if pack_d > budget:
                        return False
            if pack_d == budget and forb != avail:
                avail = forb
                continue

            if len(moves) == 2:
                if moves[0][0] < moves[1][0]:
                    moves = (moves[1], moves[0])
            else:
                moves = sorted(moves, reverse=True)

            nb = budget - 1
            for _, s_mask, s_bit in moves:
                new_rem = rem & ~s_mask
                if not new_rem:
                    return True
                avail ^= s_bit
                if dfs(new_rem, avail, nb):
                    return True
            return False

    for depth in range(lb, ub):
        if dfs(rem, all_avail, depth):
            return depth
    return ub


def _solve_instance(full, raw_subs):
    bits = _BITS
    rem = full
    subs = raw_subs
    forced = 0

    while True:
        uniq = set()
        once = 0
        twice = 0
        for s in subs:
            sm = s & rem
            if sm:
                if sm == rem:
                    return forced + 1
                if sm not in uniq:
                    uniq.add(sm)
                    twice |= once & sm
                    once |= sm
        if once != rem:
            return -1

        unique = once & ~twice
        if unique:
            fcov = 0
            next_subs = []
            for s in uniq:
                if s & unique:
                    forced += 1
                    fcov |= s
                else:
                    next_subs.append(s)
            rem &= ~fcov
            if not rem:
                return forced
            subs = next_subs
            continue

        subs_sorted = sorted(uniq, reverse=True)
        subs_sorted = sorted(subs_sorted, key=int.bit_count, reverse=True)
        kept = []
        prev_sz = -1
        strict_end = 0
        for s in subs_sorted:
            sz = s.bit_count()
            if sz != prev_sz:
                prev_sz = sz
                strict_end = len(kept)
            for i in range(strict_end):
                if (s & kept[i]) == s:
                    break
            else:
                kept.append(s)

        if len(kept) < len(subs_sorted):
            once = 0
            twice = 0
            for s in kept:
                twice |= once & s
                once |= s
            unique = once & ~twice
            if unique:
                fcov = 0
                next_subs = []
                for s in kept:
                    if s & unique:
                        forced += 1
                        fcov |= s
                    else:
                        next_subs.append(s)
                rem &= ~fcov
                if not rem:
                    return forced
                subs = next_subs
                continue

        cov_by_b = {}
        c = rem
        while c:
            b = c & -c
            c ^= b
            cov_by_b[b] = 0
        for i, s in enumerate(kept):
            sb = bits[i]
            c = s
            while c:
                b = c & -c
                c ^= b
                cov_by_b[b] |= sb

        seen_cov = set()
        elem_items = []
        drop_mask = 0
        for b, cm in cov_by_b.items():
            if cm in seen_cov:
                drop_mask |= b
            else:
                seen_cov.add(cm)
                elem_items.append((cm.bit_count(), cm, b))
        elem_items = sorted(elem_items)
        kept_covs = []
        prev_sz = -1
        strict_end = 0
        for sz, cm, b in elem_items:
            if sz != prev_sz:
                prev_sz = sz
                strict_end = len(kept_covs)
            for i in range(strict_end):
                cp = kept_covs[i]
                if (cp & cm) == cp:
                    drop_mask |= b
                    break
            else:
                kept_covs.append(cm)
        if drop_mask:
            rem &= ~drop_mask
            subs = kept
            continue

        subs = kept
        break

    total = forced
    rem_subs = subs
    unvisited = rem
    while unvisited:
        comp_rem = unvisited & -unvisited
        frontier = comp_rem
        comp_subs = []
        while frontier:
            new_rem = comp_rem
            unused = []
            for s in rem_subs:
                if s & frontier:
                    comp_subs.append(s)
                    new_rem |= s
                else:
                    unused.append(s)
            frontier = new_rem & ~comp_rem
            comp_rem = new_rem
            rem_subs = unused
        unvisited &= ~comp_rem
        total += _solve_component(comp_rem, comp_subs)
    return total


def main():
    in_dir = os.environ.get("MAKEFUN_INPUT_DIR") or "/input"
    out_dir = os.environ.get("MAKEFUN_OUTPUT_DIR") or "/output"
    in_name = ""
    for name in os.listdir(in_dir):
        if name.endswith(".in"):
            in_name = name
            break
    if not in_name:
        return
    data = _read_all(os.path.join(in_dir, in_name))
    tokens = list(map(int, data.split()))
    bits = _BITS
    t_cnt = tokens[0]
    idx = 1
    out = []
    for _ in range(t_cnt):
        u = tokens[idx]
        m = tokens[idx + 1]
        idx += 2
        full = (1 << u) - 1
        raw_subs = []
        union_all = 0
        has_full = False
        for _ in range(m):
            k = tokens[idx]
            idx += 1
            if k:
                end = idx + k
                if not has_full:
                    mask = 0
                    for v in tokens[idx:end]:
                        mask |= bits[v]
                    if mask == full:
                        has_full = True
                    else:
                        union_all |= mask
                        raw_subs.append(mask)
                idx = end
        if has_full:
            out.append("1")
        elif union_all != full:
            out.append("-1")
        else:
            out.append(str(_solve_instance(full, raw_subs)))
    payload = ("\n".join(out) + "\n").encode("ascii")
    _write_all(os.path.join(out_dir, in_name[:-3] + ".out"), payload)


if __name__ == "__main__":
    main()
