"""Plot the same active player's rendered x and z in replay coordinates."""
import json
import sys
from pathlib import Path
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
root = Path(sys.argv[1])
fig, axes = plt.subplots(2, 1, sharex=True, figsize=(9, 5))
for name in ['baseline', 'candidate']:
    frames = json.loads((root / (name + '.json')).read_text())
    player = frames[0]['active']
    for coordinate, axis in enumerate(axes, 1):
        axis.plot([f['t'] for f in frames],
                  [next((p[coordinate] for p in f['players'] if p[0] == player), float('nan')) for f in frames],
                  label=name, linestyle='-' if name == 'baseline' else '--')
        axis.set_ylabel(['x', 'z'][coordinate - 1] + ' (world units)')
axes[0].legend()
axes[1].set_xlabel('Replay time (ms)')
fig.suptitle(f'Recorded Rivals snapshots, player {player}')
fig.tight_layout()
fig.savefig(root / 'movement.png', dpi=140)
