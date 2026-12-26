import os

CELL_MASK = 0x1FF
ALL_ONES_81 = 0
for _i in range(81):
    ALL_ONES_81 |= 1 << (10 * _i)

ALL_CANDS = ALL_ONES_81 * CELL_MASK
CELL_GUARDS = ALL_ONES_81 << 9

ROW_C0_MASK = 0
for _r in range(9):
    ROW_C0_MASK |= CELL_MASK << (90 * _r)

COL_R0_MASK = 0
for _c in range(9):
    COL_R0_MASK |= CELL_MASK << (10 * _c)

BOX_TL_MASK = 0
for _br in (0, 3, 6):
    for _bc in (0, 3, 6):
        BOX_TL_MASK |= CELL_MASK << (90 * _br + 10 * _bc)

ROW_REP9 = 0
for _c in range(9):
    ROW_REP9 |= 1 << (10 * _c)

COL_REP9 = 0
for _r in range(9):
    COL_REP9 |= 1 << (90 * _r)

BOX_REP3x3 = (1 | (1 << 10) | (1 << 20)) * (1 | (1 << 90) | (1 << 180))

_row_m = [ROW_REP9 << (90 * _r) for _r in range(9)]
_col_m = [COL_REP9 << (10 * _c) for _c in range(9)]
_box_m = [
    BOX_REP3x3 << (90 * ((_b // 3) * 3) + 10 * ((_b % 3) * 3))
    for _b in range(9)
]

_keep_list = [0] * 811
_cmg_list = [0] * 811
for _i in range(81):
    _r = _i // 9
    _c = _i % 9
    _b = (_r // 3) * 3 + (_c // 3)
    _peer_ones = _row_m[_r] | _col_m[_c] | _box_m[_b]
    _cm = CELL_MASK << (10 * _i)
    _cmg_list[10 * _i + 10] = _cm
    for _d in range(9):
        _pos = 10 * _i + _d
        _bit = 1 << _pos
        _kill = _cm | (_peer_ones << _d)
        _keep_list[_pos + 1] = (ALL_CANDS ^ _kill) | _bit

KEEP_MASK = tuple(_keep_list)
CELL_MASK_BY_GBL = tuple(_cmg_list)

_c2m = [0] * 256
for _d in range(9):
    _c2m[49 + _d] = 1 << _d

_chars = b"0.123456789"
ENC3 = {}
for _a in _chars:
    _ma = _c2m[_a]
    for _b in _chars:
        _mb = _c2m[_b] << 10
        for _c in _chars:
            ENC3[bytes((_a, _b, _c))] = _ma | _mb | (_c2m[_c] << 20)

DEC3 = {}
for _d0 in range(9):
    for _d1 in range(9):
        for _d2 in range(9):
            DEC3[(1 << _d0) | (1 << (10 + _d1)) | (1 << (20 + _d2))] = bytes(
                (49 + _d0, 49 + _d1, 49 + _d2)
            )

M30 = (1 << 30) - 1
M270 = (1 << 270) - 1


def solve_one(
    line,
    _enc3=ENC3.__getitem__,
    _all=ALL_CANDS,
    _ones=ALL_ONES_81,
    _guards=CELL_GUARDS,
    _rc0=ROW_C0_MASK,
    _cr0=COL_R0_MASK,
    _btl=BOX_TL_MASK,
    _rrep=ROW_REP9,
    _crep=COL_REP9,
    _brep=BOX_REP3x3,
    _keep=KEEP_MASK,
    _cmg=CELL_MASK_BY_GBL,
    _m270=M270,
):
    b0 = (
        _enc3(line[0:3])
        | (_enc3(line[3:6]) << 30)
        | (_enc3(line[6:9]) << 60)
        | (_enc3(line[9:12]) << 90)
        | (_enc3(line[12:15]) << 120)
        | (_enc3(line[15:18]) << 150)
        | (_enc3(line[18:21]) << 180)
        | (_enc3(line[21:24]) << 210)
        | (_enc3(line[24:27]) << 240)
    )
    b1 = (
        _enc3(line[27:30])
        | (_enc3(line[30:33]) << 30)
        | (_enc3(line[33:36]) << 60)
        | (_enc3(line[36:39]) << 90)
        | (_enc3(line[39:42]) << 120)
        | (_enc3(line[42:45]) << 150)
        | (_enc3(line[45:48]) << 180)
        | (_enc3(line[48:51]) << 210)
        | (_enc3(line[51:54]) << 240)
    )
    b2 = (
        _enc3(line[54:57])
        | (_enc3(line[57:60]) << 30)
        | (_enc3(line[60:63]) << 60)
        | (_enc3(line[63:66]) << 90)
        | (_enc3(line[66:69]) << 120)
        | (_enc3(line[69:72]) << 150)
        | (_enc3(line[72:75]) << 180)
        | (_enc3(line[75:78]) << 210)
        | (_enc3(line[78:81]) << 240)
    )
    settled = b0 | (b1 << 270) | (b2 << 540)

    cg = ((settled | _guards) - _ones) & _guards
    t = settled | (settled >> 10) | (settled >> 20)
    k_row = ((t | (t >> 30) | (t >> 60)) & _rc0) * _rrep
    k_box = ((t | (t >> 90) | (t >> 180)) & _btl) * _brep
    tc = settled | (settled >> 90) | (settled >> 180)
    k_col = ((tc | (tc >> 270) | (tc >> 540)) & _cr0) * _crep
    state = (_all ^ ((cg - (cg >> 9)) | k_row | k_box | k_col)) | settled

    stack = []
    while True:
        while True:
            diff = (state | _guards) - _ones
            if (diff & _guards) != _guards:
                state = 0
                break
            rem = state & diff
            if not rem and state == settled:
                return state
            g_ge2 = ((rem | _guards) - _ones) & _guards
            sg = _guards ^ g_ge2
            naked = state & (sg - (sg >> 9))
            new_n = naked ^ settled
            if new_n:
                if not (new_n & (new_n - 1)):
                    state &= _keep[new_n.bit_length()]
                    settled |= new_n
                    continue
                k = new_n.bit_count()
                if k <= 7:
                    r = new_n
                    while r:
                        bit = r & -r
                        r ^= bit
                        state &= _keep[bit.bit_length()]
                    if (state & new_n) != new_n:
                        state = 0
                        break
                    settled |= new_n
                    continue
                cg = ((new_n | _guards) - _ones) & _guards
                t = new_n | (new_n >> 10) | (new_n >> 20)
                nr0 = (t | (t >> 30) | (t >> 60)) & _rc0
                nb0 = (t | (t >> 90) | (t >> 180)) & _btl
                tc = new_n | (new_n >> 90) | (new_n >> 180)
                nc0 = (tc | (tc >> 270) | (tc >> 540)) & _cr0
                if (
                    nr0.bit_count() != k
                    or nb0.bit_count() != k
                    or nc0.bit_count() != k
                ):
                    state = 0
                    break
                kills = (
                    (cg - (cg >> 9))
                    | (nr0 * _rrep)
                    | (nb0 * _brep)
                    | (nc0 * _crep)
                )
                state = (state & (_all ^ kills)) | new_n
                settled |= new_n
                continue

            s10 = state >> 10
            s20 = state >> 20
            x1 = state | s10
            x2 = state & s10
            t1 = x1 | s20
            t2 = x2 | (x1 & s20)

            r30 = t1 >> 30
            r60 = t1 >> 60
            ry1 = t1 | r30
            row_one = (ry1 | r60) & _rc0
            if row_one != _rc0:
                state = 0
                break
            ry2 = t2 | (t2 >> 30) | (t2 >> 60) | (t1 & r30)
            row_two = (ry2 | (ry1 & r60)) & _rc0
            h_row = state & ((row_one ^ row_two) * _rrep)

            b90 = t1 >> 90
            b180 = t1 >> 180
            by1 = t1 | b90
            box_one = (by1 | b180) & _btl
            if box_one != _btl:
                state = 0
                break
            by2 = t2 | (t2 >> 90) | (t2 >> 180) | (t1 & b90)
            box_two = (by2 | (by1 & b180)) & _btl
            h_box = state & ((box_one ^ box_two) * _brep)

            hb = h_row | h_box
            new_s = hb - (hb & settled)
            if not new_s:
                c270 = state >> 270
                c540 = state >> 540
                ca1 = state | c270
                ca2 = state & c270
                cg1 = (ca1 | c540) & _m270
                cg2 = (ca2 | (ca1 & c540)) & _m270
                cq1 = cg1 >> 90
                cq2 = cg1 >> 180
                ch1 = cg1 | cq1
                col_one = (ch1 | cq2) & _cr0
                if col_one != _cr0:
                    state = 0
                    break
                ch2 = cg2 | (cg2 >> 90) | (cg2 >> 180) | (cg1 & cq1)
                col_two = (ch2 | (ch1 & cq2)) & _cr0
                h_col = state & ((col_one ^ col_two) * _crep)
                new_s = h_col - (h_col & settled)
                if not new_s:
                    break

            if not (new_s & (new_s - 1)):
                state &= _keep[new_s.bit_length()]
                settled |= new_s
                continue
            k = new_s.bit_count()
            if k <= 7:
                r = new_s
                while r:
                    bit = r & -r
                    r ^= bit
                    state &= _keep[bit.bit_length()]
                if (state & new_s) != new_s:
                    state = 0
                    break
                settled |= new_s
                continue
            cg = ((new_s | _guards) - _ones) & _guards
            t = new_s | (new_s >> 10) | (new_s >> 20)
            nr0 = (t | (t >> 30) | (t >> 60)) & _rc0
            nb0 = (t | (t >> 90) | (t >> 180)) & _btl
            tc = new_s | (new_s >> 90) | (new_s >> 180)
            nc0 = (tc | (tc >> 270) | (tc >> 540)) & _cr0
            if (
                cg.bit_count() != k
                or nr0.bit_count() != k
                or nb0.bit_count() != k
                or nc0.bit_count() != k
            ):
                state = 0
                break
            kills = (
                (cg - (cg >> 9))
                | (nr0 * _rrep)
                | (nb0 * _brep)
                | (nc0 * _crep)
            )
            state = (state & (_all ^ kills)) | new_s
            settled |= new_s

        if not state:
            if not stack:
                return 0
            state, settled = stack.pop()
            continue

        rem2 = rem & ((rem | _guards) - _ones)
        g_ge3 = ((rem2 | _guards) - _ones) & _guards
        bivalue = g_ge2 ^ g_ge3
        if bivalue:
            g = bivalue & -bivalue
            c_bits = state & _cmg[g.bit_length()]
        else:
            best_cnt = 10
            c_bits = 0
            rg = g_ge2
            while rg:
                g = rg & -rg
                rg ^= g
                cb = state & _cmg[g.bit_length()]
                cnt = cb.bit_count()
                if cnt < best_cnt:
                    best_cnt = cnt
                    c_bits = cb
                    if cnt == 3:
                        break

        guess = c_bits & -c_bits
        stack.append((state ^ guess, settled))
        state &= _keep[guess.bit_length()]
        settled |= guess


def solve_bytes(
    data,
    _solve=solve_one,
    _dec3=DEC3.__getitem__,
    _m30=M30,
    _m270=M270,
    _join=b"".join,
):
    lines = data.splitlines()
    n = len(lines)
    idx = 0
    while idx < n:
        raw0 = lines[idx]
        first_line = raw0 if len(raw0) == 81 else raw0.strip()
        if first_line:
            if len(first_line) < 81:
                idx += 1
            break
        idx += 1
    if idx >= n:
        return b""
    ZERO_ROW = b"0" * 81 + b"\n"
    NL = b"\n"
    chunks = []
    ext = chunks.extend
    app = chunks.append
    memo = {}
    memo_get = memo.get
    for raw in (lines[idx:] if idx else lines):
        line = raw if len(raw) == 81 else raw.strip()
        if not line:
            continue
        cached = memo_get(line)
        if cached is not None:
            ext(cached)
            continue
        s = _solve(line)
        if not s:
            memo[line] = (ZERO_ROW,)
            app(ZERO_ROW)
            continue
        b0 = s & _m270
        b1 = (s >> 270) & _m270
        b2 = s >> 540
        row_t = (
            _dec3(b0 & _m30),
            _dec3((b0 >> 30) & _m30),
            _dec3((b0 >> 60) & _m30),
            _dec3((b0 >> 90) & _m30),
            _dec3((b0 >> 120) & _m30),
            _dec3((b0 >> 150) & _m30),
            _dec3((b0 >> 180) & _m30),
            _dec3((b0 >> 210) & _m30),
            _dec3(b0 >> 240),
            _dec3(b1 & _m30),
            _dec3((b1 >> 30) & _m30),
            _dec3((b1 >> 60) & _m30),
            _dec3((b1 >> 90) & _m30),
            _dec3((b1 >> 120) & _m30),
            _dec3((b1 >> 150) & _m30),
            _dec3((b1 >> 180) & _m30),
            _dec3((b1 >> 210) & _m30),
            _dec3(b1 >> 240),
            _dec3(b2 & _m30),
            _dec3((b2 >> 30) & _m30),
            _dec3((b2 >> 60) & _m30),
            _dec3((b2 >> 90) & _m30),
            _dec3((b2 >> 120) & _m30),
            _dec3((b2 >> 150) & _m30),
            _dec3((b2 >> 180) & _m30),
            _dec3((b2 >> 210) & _m30),
            _dec3(b2 >> 240),
            NL,
        )
        memo[line] = row_t
        ext(row_t)
    if not chunks:
        return b""
    return _join(chunks)


def main():
    env_in = os.environ.get("MAKEFUN_INPUT_DIR")
    in_dir = env_in or "/input"
    out_dir = os.environ.get("MAKEFUN_OUTPUT_DIR") or "/output"
    if env_in or os.path.isdir("/input"):
        os.makedirs(out_dir, exist_ok=True)
        _open = os.open
        _fstat = os.fstat
        _read = os.read
        _write = os.write
        _close = os.close
        _join_path = os.path.join
        r_flags = os.O_RDONLY | getattr(os, "O_BINARY", 0)
        w_flags = os.O_WRONLY | os.O_CREAT | os.O_TRUNC | getattr(os, "O_BINARY", 0)
        for name in sorted(os.listdir(in_dir)):
            if name.endswith(".in"):
                rfd = _open(_join_path(in_dir, name), r_flags)
                try:
                    sz = _fstat(rfd).st_size
                    data = _read(rfd, sz if sz > 0 else 65536)
                    if data and len(data) != sz:
                        parts = [data]
                        while True:
                            chunk = _read(rfd, 65536)
                            if not chunk:
                                break
                            parts.append(chunk)
                        data = b"".join(parts)
                finally:
                    _close(rfd)
                out_data = solve_bytes(data)
                wfd = _open(_join_path(out_dir, name[:-3] + ".out"), w_flags, 0o666)
                try:
                    total = len(out_data)
                    if total:
                        sent = _write(wfd, out_data)
                        if sent < total:
                            mv = memoryview(out_data)
                            while sent < total:
                                sent += _write(wfd, mv[sent:])
                finally:
                    _close(wfd)
    else:
        import sys

        data = sys.stdin.buffer.read()
        sys.stdout.buffer.write(solve_bytes(data))


if __name__ == "__main__":
    main()
