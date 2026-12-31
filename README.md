# gb-patch-tools

Shared tools for Game Boy patches and ROM collections: an assembler, patch makers, an emulator test harness and a web page that builds a patched ROM in the browser.

These repositories include it as a Git submodule:

- [gameboy-homebrew-patches](https://github.com/thisjustin816/gameboy-homebrew-patches), as `common`
- [bubblebobbledx](https://github.com/thisjustin816/bubblebobbledx), through `gameboy-homebrew-patches`
- [disneyafternoongb](https://github.com/thisjustin816/disneyafternoongb), as `common`

No ROMs or game graphics are included.

## What is here

| File | Purpose |
| --- | --- |
| `asm.py` | A small Game Boy assembler with labels, for short hooks written inside a Python build script |
| `rgbds.py` | Assembles and links longer source with [RGBDS](https://rgbds.gbdev.io/) |
| `roms.py` | Reads a ROM and stops if it is not the expected one |
| `checksum.py` | The two checksums in a cartridge's header |
| `ips.py` | Makes and applies IPS patches, for a patch to one game |
| `bps.py` | Makes BPS patches, for a collection built from several ROMs |
| `palettes.py`, `sprite_order.asm` | Game Boy Color palettes, and Game Boy sprite order on a Game Boy Color |
| `sameboy.py`, `emulator.c` | Runs ROMs in [SameBoy](https://sameboy.github.io/)'s core, alone or as a pair to compare a patched game with the original |
| `web/` | The converter page |

The Python files need Python 3.11 or later. `sameboy.py` also needs NumPy, clang and a SameBoy 1.0.5 source folder in which `make bootroms` has run.

## Use it in a repository

```bash
git submodule add https://github.com/thisjustin816/gb-patch-tools common
git submodule update --init --recursive
```

Put `common` on Python's path in the build script and import from it:

```python
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "common"))
from asm import assemble
from ips import make_ips
```

## The converter page

The page takes each game's original ROM, checks it, and applies a BPS patch in the browser. Nothing is uploaded. `convert.js` checks ROMs and applies the patch, `page.js` runs the page, and `page.css` is its layout.

GitHub Pages does not serve files from a submodule, so copy the shared files into the repository's `docs` folder:

```bash
python3 common/web/copy_page.py docs           # copy
python3 common/web/copy_page.py docs --check   # fail if a copy is out of date
```

The repository supplies three files of its own in `docs`:

- `index.html`, with elements that have the IDs `files`, `drop`, `games`, `problems`, `status` and `save`
- `collection.js`, which describes the collection
- the BPS patch, whose source is the original Game Boy ROMs joined in the order of `games`, then what `prepare` returns

```js
export const COLLECTION = {
  name: "Example Collection",       // how messages name it
  title: "EXAMPLE",                 // the title in the finished ROM's header
  output: "Example Collection.gbc",
  patch: "example.bps",
  menu: ["second", "first"],        // optional: the order on the page
  prepare: "./third.js",            // optional: a module that exports prepare(roms), for NES ROMs
  make: "./own.js",                 // optional: a module that makes the ROM itself, instead of a BPS patch
  games: [
    { id: "first", name: "First Game", release: "Game Boy, USA", title: "FIRSTGAME", sha256: "..." },
    { id: "second", name: "Second Game", release: "Game Boy, USA", title: "SECONDGAME", sha256: "..." },
    { id: "third", name: "Third Game", release: "NES, USA", system: "NES", sha256: "..." },
  ],
};
```

The `sha256` of a NES ROM leaves out its 16-byte header, because copies of the same game differ there. NES ROMs are not part of the patch's source. `prepare` gets every ROM by its `id` and returns the bytes that the patch needs from them.

A game can have a `sha1` instead of a `sha256`. A `make` module exports `make(patch, roms)`: it gets the file named in `patch`, which can be in any format, and every ROM by its `id`, and returns the finished ROM. It checks the result itself.

## Tests

```bash
python3 tests/test_ips.py
node --test tests/convert.test.mjs
```

The tests make their own data and need no ROM.
