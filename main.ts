import { closeSync, openSync, readdirSync, readSync, writeSync } from 'node:fs';

const CHUNK = 524288;

function writeAll(fd, buf, len) {
  let off = 0;
  while (off < len) {
    off += writeSync(fd, buf, off, len - off);
  }
}

function processChunk(inBuf, outBuf, n, state, outFd) {
  let i = 0;
  let o = 0;
  const n4 = n - 4;

  if (state === 2) {
    let b = 0;
    while (i < n && ((b = inBuf[i]) === 32 || b === 9)) {
      i++;
      if (i <= n4 && inBuf[i] === b) {
        const c = b;
        do {
          if (((inBuf[i] ^ c) | (inBuf[i + 1] ^ c) | (inBuf[i + 2] ^ c) | (inBuf[i + 3] ^ c)) !== 0) break;
          i += 4;
        } while (i <= n4);
      }
    }
    if (i === n) return 2;
    if (b === 10) {
      outBuf[o++] = 10;
      state = 0;
    } else {
      outBuf[o++] = 32;
      outBuf[o++] = b;
      state = 1;
    }
    i++;
  }

  while (i < n) {
    if (state === 0) {
      let b = 0;
      while (i < n) {
        b = inBuf[i];
        if (b === 32 || b === 9) {
          while (i < n && ((b = inBuf[i]) === 32 || b === 9)) {
            i++;
            if (i <= n4 && inBuf[i] === b) {
              const c = b;
              do {
                if (((inBuf[i] ^ c) | (inBuf[i + 1] ^ c) | (inBuf[i + 2] ^ c) | (inBuf[i + 3] ^ c)) !== 0) break;
                i += 4;
              } while (i <= n4);
            }
          }
          if (i === n) break;
        }
        if (b === 10) {
          outBuf[o++] = 10;
          i++;
          while (i < n && (b = inBuf[i]) === 10) {
            outBuf[o++] = 10;
            i++;
          }
          if (i === n) break;
          if (b === 32 || b === 9) continue;
        }
        outBuf[o++] = b;
        i++;
        state = 1;
        break;
      }
      if (i === n) break;
    }

    while (true) {
      while (i <= n4) {
        const b0 = inBuf[i];
        const b1 = inBuf[i + 1];
        const b2 = inBuf[i + 2];
        const b3 = inBuf[i + 3];
        if (((b0 - 33) | (b1 - 33) | (b2 - 33) | (b3 - 33)) < 0) break;
        outBuf[o] = b0;
        outBuf[o + 1] = b1;
        outBuf[o + 2] = b2;
        outBuf[o + 3] = b3;
        o += 4;
        i += 4;
      }
      let b = 0;
      while (i < n && (b = inBuf[i]) > 32) {
        outBuf[o++] = b;
        i++;
      }
      if (i === n) break;

      if (b === 32 || b === 9) {
        i++;
        if (i < n && (b = inBuf[i]) > 32) {
          outBuf[o++] = 32;
          outBuf[o++] = b;
          i++;
          continue;
        }
        while (i < n && ((b = inBuf[i]) === 32 || b === 9)) {
          i++;
          if (i <= n4 && inBuf[i] === b) {
            const c = b;
            do {
              if (((inBuf[i] ^ c) | (inBuf[i + 1] ^ c) | (inBuf[i + 2] ^ c) | (inBuf[i + 3] ^ c)) !== 0) break;
              i += 4;
            } while (i <= n4);
          }
        }
        if (i === n) {
          state = 2;
          break;
        }
        if (b === 10) {
          outBuf[o++] = 10;
          i++;
          state = 0;
          break;
        }
        outBuf[o++] = 32;
        outBuf[o++] = b;
        i++;
      } else if (b === 10) {
        outBuf[o++] = 10;
        i++;
        if (i < n && (b = inBuf[i]) > 32) {
          outBuf[o++] = b;
          i++;
          continue;
        }
        state = 0;
        break;
      } else {
        outBuf[o++] = b;
        i++;
      }
    }
  }

  if (o > 0) writeAll(outFd, outBuf, o);
  return state;
}

function run() {
  const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
  const entries = readdirSync(inDir);
  let inName = '';
  for (let k = 0; k < entries.length; k++) {
    const f = entries[k];
    if (f.endsWith('.in')) {
      inName = f;
      break;
    }
  }
  if (!inName) {
    process.exit(1);
  }
  const inPath = inDir + '/' + inName;
  const outPath = outDir + '/' + inName.slice(0, -3) + '.out';

  let inFd = -1;
  let outFd = -1;
  try {
    inFd = openSync(inPath, 'r');
    outFd = openSync(outPath, 'w');
    const inBuf = Buffer.allocUnsafe(CHUNK);
    const outBuf = Buffer.allocUnsafe(CHUNK + 4);
    let state = 0;
    let n = 0;
    while ((n = readSync(inFd, inBuf, 0, CHUNK, null)) > 0) {
      state = processChunk(inBuf, outBuf, n, state, outFd);
    }
  } finally {
    if (outFd >= 0) closeSync(outFd);
    if (inFd >= 0) closeSync(inFd);
  }
}

run();
