"""Verify that each native drawing revision really reached the recorded pixels.
Usage: python3 benchmarks/drawing-retention/verify-pixels.py RECORDING.mp4 ...
This complements native resource assertions and visual review; it is not a
performance measurement. ffmpeg preserves timestamps while sampling at 4 fps.
"""
import json
import subprocess
import sys

for path in sys.argv[1:]:
    frames = subprocess.check_output([
        'ffmpeg', '-v', 'error', '-i', path, '-vf', 'fps=4,scale=160:360',
        '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-',
    ])
    size = 160 * 360 * 3
    palette = {'green': (99, 227, 194), 'orange': (255, 197, 114), 'purple': (185, 167, 255)}
    seen = {color: [] for color in palette}
    empty = []
    for index, start in enumerate(range(0, len(frames), size)):
        frame = frames[start:start + size]
        counts = {color: 0 for color in palette}
        for offset in range(0, len(frame), 3):
            r, g, b = frame[offset:offset + 3]
            for color, (cr, cg, cb) in palette.items():
                if abs(r-cr) < 20 and abs(g-cg) < 20 and abs(b-cb) < 20:
                    counts[color] += 1
        for color, count in counts.items():
            if count > 200:
                seen[color].append(index)
        if sum(counts.values()) < 30:
            empty.append(index)
    assert all(len(samples) >= 2 for samples in seen.values()), (path, seen)
    assert min(seen['green']) < min(seen['orange']) < min(seen['purple']), seen
    assert any(max(seen['orange']) < sample < min(seen['purple']) for sample in empty), empty
    assert max(empty) > max(seen['purple']), 'Disposal must visibly remove the drawing'
    print(json.dumps({'file': path, 'sampledFrames': len(frames)//size,
                      'visibleRevisions': {color: len(samples) for color, samples in seen.items()},
                      'emptyFrames': len(empty)}))
