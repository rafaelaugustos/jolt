"""Verify the tested consumer still contains every shipped candidate file after its build."""
import argparse
import hashlib
import json
from pathlib import Path
import tarfile


def verify(archives, consumer, platform):
    manifest = json.loads((archives / 'manifest.json').read_text())
    report = consumer / 'artifacts' / 'mavis-consumer'
    installed = json.loads((report / f'{platform}-packages.json').read_text())
    if installed != manifest:
        raise ValueError('Candidate identity changed between install and acceptance')
    roots = [consumer / 'node_modules']
    if platform != 'web':
        roots.append(consumer / 'examples/catalog/node_modules')
    verified = {}
    for package in manifest['packages']:
        files = 0
        with tarfile.open(archives / package['filename'], 'r:gz') as archive:
            for entry in archive:
                if not entry.isfile():
                    continue
                path = Path(entry.name).relative_to('package')
                expected = hashlib.sha256(archive.extractfile(entry).read()).digest()
                for root in roots:
                    target = root / package['name'] / path
                    if not target.resolve().is_relative_to(root.resolve()):
                        raise ValueError(f'Unexpected linked candidate file: {target}')
                    if hashlib.sha256(target.read_bytes()).digest() != expected:
                        raise ValueError(f'Consumer file differs from tested candidate: {target}')
                files += 1
        if not files:
            raise ValueError(f"Empty package: {package['name']}")
        verified[package['name']] = files
    (report / f'{platform}-verified.json').write_text(
        json.dumps(dict(manifest=manifest, checkedFilesPerInstall=verified), indent=2) + '\n'
    )


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archives', type=Path)
    parser.add_argument('consumer', type=Path)
    parser.add_argument('platform', choices=['web', 'ios', 'android'])
    verify(**vars(parser.parse_args()))
