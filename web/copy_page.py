#!/usr/bin/env python3
"""Copy the converter page's shared files into a repository's docs folder, because GitHub Pages can't serve a submodule's files.

    python3 copy_page.py DOCS [--check]

With --check it changes nothing, and fails if a copy is missing or different."""
import argparse
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SHARED = "convert.js", "page.js", "page.css"


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("docs", type=Path, metavar="DOCS")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    old = []
    for name in SHARED:
        shared, copy = (HERE / name).read_bytes(), args.docs / name
        if copy.exists() and copy.read_bytes() == shared:
            continue
        old.append(name)
        if not args.check:
            copy.write_bytes(shared)
    if args.check and old:
        sys.exit(f"{args.docs} has old copies of {', '.join(old)}. Run copy_page.py without --check.")


if __name__ == "__main__":
    main()
