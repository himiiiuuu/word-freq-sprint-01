// Top-10 word frequency, built for speed (Node 22, stdlib only).
//
// The input holds only lowercase letters and whitespace. Rather than
// slicing a string out for every occurrence, the scan walks the raw
// bytes once and keeps each distinct word as (offset, length, count)
// inside a hand-rolled open-addressing table. The rolling hash folds
// letters in base 27, which cannot collide for words of six letters
// or fewer, so short words match on hash+length alone; longer words
// get a full byte comparison before their counts merge, which keeps
// the result exact no matter what collides.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

// Locate the single test file: the grader mounts /input and /output,
// grade-local's process driver passes directories by environment, and
// local tests may hand both paths on the command line instead.
const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
let srcPath, dstPath;
try {
  const entry = readdirSync(inDir).find((name) => name.endsWith('.in'));
  srcPath = inDir + '/' + entry;
  dstPath = outDir + '/' + entry.slice(0, -3) + '.out';
} catch {
  srcPath = process.argv[2];
  dstPath = process.argv[3];
}

const data = readFileSync(srcPath);
const size = data.length;

// Size the table from the input so growth is the exception; it still
// doubles past 70% load. A zero length marks a vacant slot, since no
// real word is empty.
let slots = 8192;
while (slots < 262144 && slots * 6 < size) slots <<= 1;
let slotMask = slots - 1;
let wordHash = new Int32Array(slots);
let wordAt = new Int32Array(slots);
let wordLen = new Int32Array(slots);
let wordHits = new Uint32Array(slots);
let occupied = [];

// Spread the base-27 hash over the table; words sharing a prefix
// would otherwise land in neighbouring slots.
function homeOf(h) {
  let x = h ^ (h >>> 16);
  x = Math.imul(x, 0x7feb352d);
  x ^= x >>> 15;
  return x & slotMask;
}

function growTable() {
  slots <<= 1;
  slotMask = slots - 1;
  const nh = new Int32Array(slots);
  const na = new Int32Array(slots);
  const nl = new Int32Array(slots);
  const nc = new Uint32Array(slots);
  const moved = [];
  for (const old of occupied) {
    let j = homeOf(wordHash[old]);
    while (nl[j] !== 0) j = (j + 1) & slotMask;
    nh[j] = wordHash[old];
    na[j] = wordAt[old];
    nl[j] = wordLen[old];
    nc[j] = wordHits[old];
    moved.push(j);
  }
  wordHash = nh;
  wordAt = na;
  wordLen = nl;
  wordHits = nc;
  occupied = moved;
}

let pos = 0;
while (pos < size) {
  if (data[pos] < 97) { pos++; continue; } // whitespace
  const begin = pos;
  let h = 0;
  let byte;
  while (pos < size && (byte = data[pos]) >= 97) {
    h = (Math.imul(h, 27) + byte - 96) | 0;
    pos++;
  }
  const len = pos - begin;
  let slot = homeOf(h);
  for (;;) {
    const held = wordLen[slot];
    if (held === 0) {
      wordHash[slot] = h;
      wordAt[slot] = begin;
      wordLen[slot] = len;
      wordHits[slot] = 1;
      occupied.push(slot);
      if (occupied.length * 10 > slots * 7) growTable();
      break;
    }
    if (held === len && wordHash[slot] === h) {
      if (len <= 6) { wordHits[slot]++; break; }
      const other = wordAt[slot];
      let k = 0;
      while (k < len && data[other + k] === data[begin + k]) k++;
      if (k === len) { wordHits[slot]++; break; }
    }
    slot = (slot + 1) & slotMask;
  }
}

// Plain byte order between two stored words; a word that is a prefix
// of the other sorts first.
function wordOrder(a, b) {
  const pa = wordAt[a];
  const pb = wordAt[b];
  const la = wordLen[a];
  const lb = wordLen[b];
  const shared = la < lb ? la : lb;
  for (let k = 0; k < shared; k++) {
    const diff = data[pa + k] - data[pb + k];
    if (diff) return diff;
  }
  return la - lb;
}

// The cutoff is the tenth-highest count. Everything above it is in;
// the tied words at the cutoff fight for the seats that remain.
const distinctCount = occupied.length;
let cutoff = 0;
if (distinctCount > 10) {
  const leaders = new Uint32Array(10);
  for (let t = 0; t < distinctCount; t++) {
    const hits = wordHits[occupied[t]];
    if (hits <= leaders[9]) continue;
    let p = 9;
    while (p > 0 && leaders[p - 1] < hits) {
      leaders[p] = leaders[p - 1];
      p--;
    }
    leaders[p] = hits;
  }
  cutoff = leaders[9];
}
const above = [];
const tied = [];
for (let t = 0; t < distinctCount; t++) {
  const slot = occupied[t];
  const hits = wordHits[slot];
  if (hits > cutoff) above.push(slot);
  else if (hits === cutoff) tied.push(slot);
}
const seatsLeft = Math.min(10 - above.length, tied.length);

// Pick the lexicographically smallest tied words by radix selection:
// within a round every candidate shares the prefix before the current
// position, so the byte there (or end-of-word, key 0) orders them.
// Whole buckets below the decisive one are taken; that bucket alone
// is refined one byte deeper. A tie among tens of thousands of words
// therefore costs a few linear passes instead of a full sort.
const chosen = [];
if (seatsLeft > 0) {
  let pool = tied;
  let wanted = seatsLeft;
  let depth = 0;
  while (pool.length > wanted) {
    const buckets = Array.from({ length: 27 }, () => []);
    for (const slot of pool) {
      const key = depth < wordLen[slot]
        ? data[wordAt[slot] + depth] - 96
        : 0;
      buckets[key].push(slot);
    }
    let taken = 0;
    let b = 0;
    while (taken + buckets[b].length < wanted) {
      taken += buckets[b].length;
      b++;
    }
    for (let j = 0; j < b; j++) chosen.push(...buckets[j]);
    wanted -= taken;
    pool = buckets[b];
    depth++;
  }
  chosen.push(...pool);
}

const winners = above.concat(chosen);
winners.sort((a, b) => wordHits[b] - wordHits[a] || wordOrder(a, b));

let answer = '';
for (const slot of winners) {
  answer += data.toString('latin1', wordAt[slot], wordAt[slot] + wordLen[slot]) +
    ' ' + wordHits[slot] + '\n';
}
writeFileSync(dstPath, answer);
