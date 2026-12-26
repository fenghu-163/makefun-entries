import os

_INT_BYTES = [str(i).encode("ascii") for i in range(501)]
_TRANS = [None] * 123
_TBL = bytearray(b"0" * 256)
for _c in range(97, 123):
    _TBL[_c] = 49
    _TRANS[_c] = bytes(_TBL)
    _TBL[_c] = 48
del _TBL, _c
_BIT = tuple(1 << (b - 1) if b > 0 else 0 for b in range(502))
_NEG1_123 = [-1] * 123


def solve(data: bytes) -> bytes:
    if b"\r" in data:
        data = data.replace(b"\r\n", b"\n").replace(b"\r", b"\n")
    end_data = len(data)
    if end_data == 0:
        return b""
    if data[-1] != 10:
        data += b"\n"
        end_data += 1

    pos = 0
    out = []
    out_append = out.append
    data_find = data.find
    int_bytes = _INT_BYTES
    trans = _TRANS
    bit_tbl = _BIT
    neg1_tpl = _NEG1_123
    b_zero = b"0"
    b_one = b"1"
    b_neg1 = b"-1"
    b_nl = b"\n"
    b_sp = b" "
    bytes_translate = bytes.translate
    to_int = int
    from_bytes = int.from_bytes

    while pos < end_data:
        if data[pos] == 10:
            pos += 1
            continue
        nl = data_find(b_nl, pos)
        t = to_int(data[pos:nl])
        pos = nl + 1
        for _ in range(t):
            nl = data_find(b_nl, pos)
            sp1 = data_find(b_sp, pos, nl)
            length = sp1 - pos
            start = data[pos:sp1]
            e_start = sp1 + 1
            end = data[e_start : e_start + length]
            n = to_int(data[e_start + length + 1 : nl])
            pos = nl + 1
            stride = length + 1
            pos_end = pos + n * stride

            if start == end:
                out_append(b_zero)
                pos = pos_end
                continue

            idx = data_find(b_nl + end + b_nl, pos - 1, pos_end)
            if idx < 0:
                out_append(b_neg1)
                pos = pos_end
                continue

            if length == 1:
                out_append(b_one)
                pos = pos_end
                continue

            d_xor = from_bytes(start) ^ from_bytes(end)
            if ((d_xor.bit_length() - 1) >> 3) == (((d_xor & -d_xor).bit_length() - 1) >> 3):
                out_append(b_one)
                pos = pos_end
                continue

            if n == 1:
                out_append(b_neg1)
                pos = pos_end
                continue

            end_idx = (idx - pos + 1) // stride
            end_bit = 1 << (n - 1 - end_idx)
            s_raw = data_find(b_nl + start + b_nl, pos - 1, pos_end)
            s_idx = (s_raw - pos + 1) // stride if s_raw >= 0 else -1

            all_mask = (1 << n) - 1
            active = []
            const_diff = 0
            dead = False

            for p in range(length):
                col = data[pos + p : pos_end : stride]
                c_first = col[0]
                if col.count(c_first) == n:
                    if s_idx == -1 and start[p] != c_first:
                        const_diff += 1
                        if const_diff == 2:
                            dead = True
                            break
                else:
                    active.append((-len(set(col[:48])), p, col, neg1_tpl.copy()))

            pos = pos_end
            if dead:
                out_append(b_neg1)
                continue

            active = sorted(active)
            k = len(active)

            if s_idx != -1:
                front_a = 1 << (n - 1 - s_idx)
                dist = 0
            else:
                if const_diff == 1:
                    o = all_mask
                    for _, p, col_i, m_i in active:
                        ch = start[p]
                        a = to_int(bytes_translate(col_i, trans[ch]), 2) if ch in col_i else 0
                        m_i[ch] = a
                        o &= a
                        if not o:
                            break
                    front_a = o
                else:
                    _, p0_s, c0_s, m0_s = active[0]
                    ch0 = start[p0_s]
                    a0 = to_int(bytes_translate(c0_s, trans[ch0]), 2) if ch0 in c0_s else 0
                    m0_s[ch0] = a0
                    _, p1_s, c1_s, m1_s = active[1]
                    ch1 = start[p1_s]
                    a1 = to_int(bytes_translate(c1_s, trans[ch1]), 2) if ch1 in c1_s else 0
                    m1_s[ch1] = a1
                    o = a0 | a1
                    if o and k > 2:
                        z = a0 & a1
                        for i in range(2, k):
                            _, pi, col_i, m_i = active[i]
                            ch = start[pi]
                            a = to_int(bytes_translate(col_i, trans[ch]), 2) if ch in col_i else 0
                            m_i[ch] = a
                            o = (o & a) | z
                            if not o:
                                break
                            z &= a
                    front_a = o
                if not front_a:
                    out_append(b_neg1)
                    continue
                dist = 1

            front_b = end_bit
            unvisited = all_mask ^ front_a ^ front_b

            if k == 1:
                out_append(int_bytes[dist + 1])
                continue

            c0 = active[0][2]
            m0 = active[0][3]
            c1 = active[1][2]
            m1 = active[1][3]
            if k >= 3:
                c2 = active[2][2]
                m2 = active[2][3]
            if k >= 4:
                c3 = active[3][2]
                m3 = active[3][3]
            if k == 5:
                c4 = active[4][2]
                m4 = active[4][3]
            elif k > 5:
                tail_cm = tuple((item[2], item[3]) for item in active[3:])

            ans = -1
            while front_a:
                if front_a.bit_count() > front_b.bit_count():
                    front_a, front_b = front_b, front_a

                cand_pool = unvisited | front_b
                cur = front_a
                next_a = 0

                if k == 2:
                    while cur:
                        bl = cur.bit_length()
                        cur ^= bit_tbl[bl]
                        wi = n - bl
                        ch = c0[wi]
                        a0 = m0[ch]
                        if a0 < 0:
                            a0 = to_int(bytes_translate(c0, trans[ch]), 2)
                            m0[ch] = a0
                        ch = c1[wi]
                        a1 = m1[ch]
                        if a1 < 0:
                            a1 = to_int(bytes_translate(c1, trans[ch]), 2)
                            m1[ch] = a1
                        o = cand_pool & (a0 | a1)
                        if o:
                            if o & front_b:
                                ans = dist + 1
                                break
                            next_a |= o
                            cand_pool ^= o
                elif k == 3:
                    while cur:
                        bl = cur.bit_length()
                        cur ^= bit_tbl[bl]
                        wi = n - bl
                        ch = c0[wi]
                        a0 = m0[ch]
                        if a0 < 0:
                            a0 = to_int(bytes_translate(c0, trans[ch]), 2)
                            m0[ch] = a0
                        ch = c1[wi]
                        a1 = m1[ch]
                        if a1 < 0:
                            a1 = to_int(bytes_translate(c1, trans[ch]), 2)
                            m1[ch] = a1
                        o = cand_pool & (a0 | a1)
                        if o:
                            z = o & a0 & a1
                            ch = c2[wi]
                            a2 = m2[ch]
                            if a2 < 0:
                                a2 = to_int(bytes_translate(c2, trans[ch]), 2)
                                m2[ch] = a2
                            o = (o & a2) | z
                            if o:
                                if o & front_b:
                                    ans = dist + 1
                                    break
                                next_a |= o
                                cand_pool ^= o
                elif k == 4:
                    while cur:
                        bl = cur.bit_length()
                        cur ^= bit_tbl[bl]
                        wi = n - bl
                        ch = c0[wi]
                        a0 = m0[ch]
                        if a0 < 0:
                            a0 = to_int(bytes_translate(c0, trans[ch]), 2)
                            m0[ch] = a0
                        ch = c1[wi]
                        a1 = m1[ch]
                        if a1 < 0:
                            a1 = to_int(bytes_translate(c1, trans[ch]), 2)
                            m1[ch] = a1
                        o = cand_pool & (a0 | a1)
                        if o:
                            z = o & a0 & a1
                            ch = c2[wi]
                            a2 = m2[ch]
                            if a2 < 0:
                                a2 = to_int(bytes_translate(c2, trans[ch]), 2)
                                m2[ch] = a2
                            o = (o & a2) | z
                            if o:
                                z &= a2
                                ch = c3[wi]
                                a3 = m3[ch]
                                if a3 < 0:
                                    a3 = to_int(bytes_translate(c3, trans[ch]), 2)
                                    m3[ch] = a3
                                o = (o & a3) | z
                                if o:
                                    if o & front_b:
                                        ans = dist + 1
                                        break
                                    next_a |= o
                                    cand_pool ^= o
                elif k == 5:
                    while cur:
                        bl = cur.bit_length()
                        cur ^= bit_tbl[bl]
                        wi = n - bl
                        ch = c0[wi]
                        a0 = m0[ch]
                        if a0 < 0:
                            a0 = to_int(bytes_translate(c0, trans[ch]), 2)
                            m0[ch] = a0
                        ch = c1[wi]
                        a1 = m1[ch]
                        if a1 < 0:
                            a1 = to_int(bytes_translate(c1, trans[ch]), 2)
                            m1[ch] = a1
                        o = cand_pool & (a0 | a1)
                        if o:
                            z = o & a0 & a1
                            ch = c2[wi]
                            a2 = m2[ch]
                            if a2 < 0:
                                a2 = to_int(bytes_translate(c2, trans[ch]), 2)
                                m2[ch] = a2
                            if z:
                                o = (o & a2) | z
                                if o:
                                    z &= a2
                                    ch = c3[wi]
                                    a3 = m3[ch]
                                    if a3 < 0:
                                        a3 = to_int(bytes_translate(c3, trans[ch]), 2)
                                        m3[ch] = a3
                                    if z:
                                        o = (o & a3) | z
                                        if o:
                                            z &= a3
                                            ch = c4[wi]
                                            a4 = m4[ch]
                                            if a4 < 0:
                                                a4 = to_int(bytes_translate(c4, trans[ch]), 2)
                                                m4[ch] = a4
                                            o = (o & a4) | z
                                    else:
                                        o &= a3
                                        if o:
                                            ch = c4[wi]
                                            a4 = m4[ch]
                                            if a4 < 0:
                                                a4 = to_int(bytes_translate(c4, trans[ch]), 2)
                                                m4[ch] = a4
                                            o &= a4
                            else:
                                o &= a2
                                if o:
                                    ch = c3[wi]
                                    a3 = m3[ch]
                                    if a3 < 0:
                                        a3 = to_int(bytes_translate(c3, trans[ch]), 2)
                                        m3[ch] = a3
                                    o &= a3
                                    if o:
                                        ch = c4[wi]
                                        a4 = m4[ch]
                                        if a4 < 0:
                                            a4 = to_int(bytes_translate(c4, trans[ch]), 2)
                                            m4[ch] = a4
                                        o &= a4
                            if o:
                                if o & front_b:
                                    ans = dist + 1
                                    break
                                next_a |= o
                                cand_pool ^= o
                else:
                    while cur:
                        bl = cur.bit_length()
                        cur ^= bit_tbl[bl]
                        wi = n - bl
                        ch = c0[wi]
                        a0 = m0[ch]
                        if a0 < 0:
                            a0 = to_int(bytes_translate(c0, trans[ch]), 2)
                            m0[ch] = a0
                        ch = c1[wi]
                        a1 = m1[ch]
                        if a1 < 0:
                            a1 = to_int(bytes_translate(c1, trans[ch]), 2)
                            m1[ch] = a1
                        o = cand_pool & (a0 | a1)
                        if o:
                            z = o & a0 & a1
                            ch = c2[wi]
                            a2 = m2[ch]
                            if a2 < 0:
                                a2 = to_int(bytes_translate(c2, trans[ch]), 2)
                                m2[ch] = a2
                            if z:
                                o = (o & a2) | z
                                if o:
                                    z &= a2
                            else:
                                o &= a2
                            if o:
                                if z:
                                    for col_i, m_i in tail_cm:
                                        ch = col_i[wi]
                                        a = m_i[ch]
                                        if a < 0:
                                            a = to_int(bytes_translate(col_i, trans[ch]), 2)
                                            m_i[ch] = a
                                        if z:
                                            o = (o & a) | z
                                            if not o:
                                                break
                                            z &= a
                                        else:
                                            o &= a
                                            if not o:
                                                break
                                else:
                                    for col_i, m_i in tail_cm:
                                        ch = col_i[wi]
                                        a = m_i[ch]
                                        if a < 0:
                                            a = to_int(bytes_translate(col_i, trans[ch]), 2)
                                            m_i[ch] = a
                                        o &= a
                                        if not o:
                                            break
                            if o:
                                if o & front_b:
                                    ans = dist + 1
                                    break
                                next_a |= o
                                cand_pool ^= o

                if ans != -1 or not next_a:
                    break
                unvisited ^= next_a
                front_a = next_a
                dist += 1

            out_append(int_bytes[ans] if ans != -1 else b_neg1)

    return b"\n".join(out) + b"\n" if out else b""


def main() -> None:
    if "MAKEFUN_INPUT_DIR" in os.environ or os.path.isdir("/input"):
        in_dir = os.environ.get("MAKEFUN_INPUT_DIR") or "/input"
        out_dir = os.environ.get("MAKEFUN_OUTPUT_DIR") or "/output"
        os.makedirs(out_dir, exist_ok=True)
        for name in sorted(os.listdir(in_dir)):
            if name.endswith(".in"):
                with open(os.path.join(in_dir, name), "rb") as f:
                    data = f.read()
                res = solve(data)
                with open(os.path.join(out_dir, name[:-3] + ".out"), "wb") as f:
                    f.write(res)
    else:
        import sys
        data = sys.stdin.buffer.read()
        sys.stdout.buffer.write(solve(data))


if __name__ == "__main__":
    main()
