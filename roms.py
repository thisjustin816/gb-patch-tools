"""Read ROMs and check that they are the expected ones."""
import hashlib
import sys
from pathlib import Path


def md5(data):
    return hashlib.md5(data).hexdigest()


def read_rom(path, expected):
    """The file's bytes. Ends the program if its md5 is not the expected one."""
    data = Path(path).read_bytes()
    if md5(data) != expected:
        sys.exit(f"{path}: md5 is {md5(data)}, expected {expected}")
    return data
