"""Preserve executable mode and UTF-8 names, omit Finder metadata."""
from pathlib import Path
from sys import argv
from zipfile import ZipFile, ZIP_DEFLATED

bundle = Path(argv[1])
with ZipFile(bundle.parent/'扑通·Mac.zip','w',compression=ZIP_DEFLATED) as archive:
    for path in sorted(bundle.rglob('*')):
        if path.is_file() and not path.name.startswith('.'):
            archive.write(path,path.relative_to(bundle.parent))
