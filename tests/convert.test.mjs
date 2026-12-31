// node --test tests/convert.test.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join as path } from "node:path";
import { test } from "node:test";
import { applyBps, build, identify } from "../web/convert.js";

const ROOT = path(import.meta.dirname, "..");

function makeBps(source, target) {
  const folder = mkdtempSync(path(tmpdir(), "bps-"));
  try {
    writeFileSync(path(folder, "source"), source);
    writeFileSync(path(folder, "target"), target);
    const code = "import sys; sys.path.insert(0, sys.argv[1]); from bps import make_bps; read = lambda name: open(f'{sys.argv[2]}/{name}', 'rb').read(); "
      + "open(f'{sys.argv[2]}/patch', 'wb').write(make_bps(read('source'), read('target')))";
    execFileSync("python3", ["-c", code, ROOT, folder]);
    return new Uint8Array(readFileSync(path(folder, "patch")));
  } finally {
    rmSync(folder, { recursive: true });
  }
}

const noise = (size, seed) => Uint8Array.from({ length: size }, () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) >> 16);
const source = noise(5000, 1);
const target = Uint8Array.from([...source.subarray(0, 900), ...noise(40, 2), ...source.subarray(3000, 4500), ...source.subarray(100, 300), ...new Uint8Array(700).fill(255), ...noise(40, 2), ...source.subarray(2380, 2500)]);

test("a patch rebuilds its target", () => {
  const patch = makeBps(source, target);
  assert.ok(patch.length < 200, `the patch has ${patch.length} bytes, so it copies too little`);
  assert.deepEqual(applyBps(patch, source), target);
});

test("a changed patch or source is refused", () => {
  const patch = makeBps(source, target);
  for (const at of [0, 10, patch.length - 1]) {
    const changed = patch.slice();
    changed[at] ^= 1;
    assert.throws(() => applyBps(changed, source), /download/);
  }
  const other = source.slice();
  other[4999] ^= 1;
  assert.throws(() => applyBps(patch, other), /not the ones/);
});

const rom = (title, fill) => {
  const bytes = new Uint8Array(0x8000).fill(fill);
  bytes.fill(0, 0x134, 0x144);
  bytes.set(new TextEncoder().encode(title), 0x134);
  return bytes;
};
const nes = (fill, header = 0) => {
  const bytes = new Uint8Array(16 + 0x6000).fill(fill);
  bytes.fill(header, 0, 16);
  bytes.set(new TextEncoder().encode("NES\x1a"));
  return bytes;
};
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const roms = { second: rom("SECOND", 2), first: rom("FIRST", 1) };
const COLLECTION = {
  name: "Both Games", title: "BOTHGAMES",
  games: [
    { id: "first", name: "First Game", title: "FIRST", sha256: sha256(roms.first) },
    { id: "second", name: "Second Game", title: "SECOND", sha256: sha256(roms.second) },
  ],
};

test("a file is named for what it is", async () => {
  assert.equal((await identify(roms.second, COLLECTION)).game.id, "second");
  const problem = async (bytes) => (await identify(bytes, COLLECTION)).problem;
  assert.match(await problem(rom("SECOND", 3)), /version of Second Game/);
  assert.match(await problem(rom("BOTHGAMES", 3)), /already Both Games/);
  assert.match(await problem(rom("OTHER", 3)), /not one of/);
  assert.match(await problem(nes(3)), /is a NES ROM, but not one/);
  assert.match(await problem(new TextEncoder().encode("PK\x03\x04")), /ZIP/);
});

test("the ROMs are joined in the collection's order", async () => {
  const wanted = Uint8Array.from([...roms.second, ...roms.first]);
  const patch = makeBps(Uint8Array.from([...roms.first, ...roms.second]), wanted);
  assert.deepEqual(await build(patch, COLLECTION, roms), wanted);
});

test("a NES ROM is known whatever its header says", async () => {
  const collection = { ...COLLECTION, games: [{ id: "third", name: "Third Game", system: "NES", sha256: sha256(nes(4).subarray(16)) }] };
  for (const header of [0, 1]) assert.equal((await identify(nes(4, header), collection)).game.id, "third");
});

test("the patch reads what prepare makes of the NES ROMs after the Game Boy ROMs", async () => {
  const module = "export const prepare = async (roms) => roms.third.subarray(16).map((value) => value ^ 255);";
  const collection = { prepare: `data:text/javascript,${encodeURIComponent(module)}`, games: [{ id: "third", system: "NES" }, ...COLLECTION.games] };
  const all = { ...roms, third: Uint8Array.from([...new Uint8Array(16), ...noise(3000, 5)]) };
  const made = all.third.subarray(16).map((value) => value ^ 255);
  const wanted = Uint8Array.from([...made, ...roms.first]);
  assert.deepEqual(await build(makeBps(Uint8Array.from([...roms.first, ...roms.second, ...made]), wanted), collection, all), wanted);
});

test("a SHA-1 is enough to know a game", async () => {
  const sha1 = createHash("sha1").update(roms.first).digest("hex");
  const collection = { ...COLLECTION, games: [{ ...COLLECTION.games[0], sha256: undefined, sha1 }, COLLECTION.games[1]] };
  assert.equal((await identify(roms.first, collection)).game.id, "first");
  assert.equal((await identify(roms.second, collection)).game.id, "second");
  assert.match((await identify(rom("FIRST", 3), collection)).problem, /version of First Game/);
});

test("a make module makes the ROM from the patch file and the ROMs", async () => {
  const module = "export const make = async (patch, roms) => Uint8Array.from([...patch, ...roms.second.subarray(0, 9), ...roms.first.subarray(0, 5)]);";
  const collection = { ...COLLECTION, make: `data:text/javascript,${encodeURIComponent(module)}` };
  const patch = noise(20, 6);
  assert.deepEqual(await build(patch, collection, roms), Uint8Array.from([...patch, ...roms.second.subarray(0, 9), ...roms.first.subarray(0, 5)]));
});
