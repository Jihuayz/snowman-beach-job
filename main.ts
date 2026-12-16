// snowman-beach-job — Node 22, standard library only, no network.
// One original square picture: a snowman on his first day at a beach
// job, selling ice cream in full summer sun and bravely pretending
// he is not melting — apron on, cone held high, puddle spreading at
// his base. The program validates the bundled picture against the
// gate (whole PNG or JPEG, exactly 1024x1024, at most 1 MiB) and
// copies it to the output directory as entry.png, unchanged.
//   mkdir -p out && OUTPUT_DIR=out node main.ts
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const LIMIT_BYTES = 1_048_576; // 1 MiB, the gate's ceiling
const LIMIT_SIDE = 1024; // square, 1024 pixels a side

const here = dirname(fileURLToPath(import.meta.url));
const bundled = join(here, 'entry.png');
const outDir = process.env.OUTPUT_DIR ?? process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const written = join(outDir, 'entry.png');

const picture = readFileSync(bundled);
const { width, height } = readSize(picture);
if (picture.length > LIMIT_BYTES) {
  throw new Error(`entry.png is ${picture.length} bytes, past the ${LIMIT_BYTES} limit`);
}
if (width !== LIMIT_SIDE || height !== LIMIT_SIDE) {
  throw new Error(`entry.png measures ${width}x${height}, not ${LIMIT_SIDE}x${LIMIT_SIDE}`);
}

mkdirSync(outDir, { recursive: true });
copyFileSync(bundled, written);
const fingerprint = createHash('sha256').update(picture).digest('hex');
console.log(`snowman beach job (definitely not melting): ${picture.length} bytes, ${width}x${height}, sha256 ${fingerprint} -> ${written}`);

// Dimensions straight from the header, dependency-free. A PNG stores
// them in IHDR (big-endian uint32, offsets 16 and 20); a JPEG stores
// height then width in its first SOF0/SOF2 frame segment.
function readSize(buf: Buffer): { width: number; height: number } {
  if (buf.length >= 24 && buf.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') {
    if (buf.subarray(12, 16).toString('ascii') !== 'IHDR') {
      throw new Error('PNG is missing the IHDR chunk its size lives in');
    }
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xd8) {
    let pos = 2;
    while (pos + 9 < buf.length) {
      if (buf[pos] !== 0xff) { pos += 1; continue; }
      const marker = buf[pos + 1];
      if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
        pos += 2; continue;
      }
      const segmentLength = buf.readUInt16BE(pos + 2);
      if (marker === 0xc0 || marker === 0xc2) {
        return { height: buf.readUInt16BE(pos + 5), width: buf.readUInt16BE(pos + 7) };
      }
      pos += 2 + segmentLength;
    }
    throw new Error('JPEG carries no start-of-frame segment to measure');
  }
  throw new Error('entry picture is not a PNG or a JPEG at all');
}
