import os
import sys

_O_BINARY = getattr(os, "O_BINARY", 0)
_DEL_DIGITS_WS = b"0123456789\n\r"
_ALPHA_WS_TO_SPACE = bytes.maketrans(b"abcdefghijklmnopqrstuvwxyz\n\r", b" " * 28)
_CLASS_TBL = bytes.maketrans(
    b"abcdefghijklmnopqrstuvwxyz0123456789\n\r",
    b"A" * 26 + b"D" * 10 + b"AA",
)
_SINGLE_ALPHA = (
    b"a", b"b", b"c", b"d", b"e", b"f", b"g", b"h", b"i", b"j",
    b"k", b"l", b"m", b"n", b"o", b"p", b"q", b"r", b"s", b"t",
    b"u", b"v", b"w", b"x", b"y", b"z",
)
_SINGLE = (b"",) * 97 + _SINGLE_ALPHA


class _RunDict(dict):
    __slots__ = ()

    def __missing__(self, key: bytes) -> bytes:
        val = self[b"1"] * int(key)
        self[key] = val
        return val


def _build_u16() -> list:
    if sys.byteorder == "little":
        tbl = [None] * 14715
        for c in range(97, 123):
            ch = _SINGLE[c]
            tbl[c | 12544] = ch
            tbl[c | 12800] = ch * 2
            tbl[c | 13056] = ch * 3
            tbl[c | 13312] = ch * 4
            tbl[c | 13568] = ch * 5
            tbl[c | 13824] = ch * 6
            tbl[c | 14080] = ch * 7
            tbl[c | 14336] = ch * 8
            tbl[c | 14592] = ch * 9
    else:
        tbl = [None] * 31290
        for c in range(97, 123):
            ch = _SINGLE[c]
            hi = c << 8
            for d in range(1, 10):
                tbl[hi | (48 + d)] = ch * d
    return tbl


def _write_all(fd: int, buf: bytes) -> None:
    total = len(buf)
    written = os.write(fd, buf)
    if written < total:
        view = memoryview(buf)
        while written < total:
            n = os.write(fd, view[written:])
            if n <= 0:
                raise OSError("short write")
            written += n


def decode(data: bytes) -> tuple[bytes, bool]:
    end = len(data)
    while end and data[end - 1] < 48:
        end -= 1
    if not end:
        return b"\n", False

    letters = data.translate(None, _DEL_DIGITS_WS)
    n = len(letters)
    if n == 1:
        return letters * int(data[1:end]), True

    join = b"".join
    extra = end - (n << 1)
    if extra == 0 and n >= 256:
        u16_get = _build_u16().__getitem__
        return join(map(u16_get, memoryview(data)[:end].cast("H"))), True

    if extra <= (n >> 5) and n >= 256:
        u16_get = _build_u16().__getitem__
        cls = data.translate(_CLASS_TBL)
        mv = memoryview(data)
        parts = []
        append = parts.append
        find = cls.find
        single = _SINGLE
        start = 0
        pos = find(b"DD")
        while pos != -1:
            pair_start = pos - 1
            if pair_start > start:
                append(join(map(u16_get, mv[start:pair_start].cast("H"))))
            pair_end = find(b"A", pos + 2)
            if pair_end == -1:
                pair_end = end
            append(single[data[pair_start]] * int(data[pair_start + 1:pair_end]))
            start = pair_end
            pos = find(b"DD", start)
        if start < end:
            append(join(map(u16_get, mv[start:end].cast("H"))))
        append(b"\n")
        return join(parts), False

    dicts = [None] * 123
    for c in range(97, 123):
        d = _RunDict()
        d[b"1"] = _SINGLE[c]
        dicts[c] = d
    counts_it = iter(data.translate(_ALPHA_WS_TO_SPACE).split(b" "))
    next(counts_it)
    return join(map(dict.__getitem__, map(dicts.__getitem__, letters), counts_it)), True


def main() -> None:
    in_dir = os.environ.get("MAKEFUN_INPUT_DIR") or "/input"
    out_dir = os.environ.get("MAKEFUN_OUTPUT_DIR") or "/output"
    in_name = ""
    for name in os.listdir(in_dir):
        if name.endswith(".in"):
            in_name = name
            break
    in_path = os.path.join(in_dir, in_name)
    out_path = os.path.join(out_dir, in_name[:-3] + ".out")

    fd_in = os.open(in_path, os.O_RDONLY | _O_BINARY)
    try:
        size = os.fstat(fd_in).st_size
        if size:
            data = os.read(fd_in, size)
            if len(data) < size:
                chunks = [data] if data else []
                rem = size - len(data)
                while rem > 0:
                    chunk = os.read(fd_in, rem)
                    if not chunk:
                        break
                    chunks.append(chunk)
                    rem -= len(chunk)
                data = b"".join(chunks)
        else:
            chunks = []
            while True:
                chunk = os.read(fd_in, 65536)
                if not chunk:
                    break
                chunks.append(chunk)
            data = b"".join(chunks)
    finally:
        os.close(fd_in)

    out, add_nl = decode(data)

    fd_out = os.open(
        out_path,
        os.O_WRONLY | os.O_CREAT | os.O_TRUNC | _O_BINARY,
        0o644,
    )
    try:
        _write_all(fd_out, out)
        if add_nl:
            _write_all(fd_out, b"\n")
    finally:
        os.close(fd_out)


if __name__ == "__main__":
    main()
