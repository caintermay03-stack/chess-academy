"""Sort the Lichess puzzle database (CC0) by theme and rating.
Reads the CSV on stdin and writes index.json and t/<theme>.json into the folder given."""
import csv, json, os, random, subprocess, sys, datetime
from collections import Counter

BANDS = [0, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2400]
KEEP = 50  # puzzles kept for each theme and rating band

def build(lines, out):
    random.seed(1)
    cells, seen, total = {}, Counter(), 0
    for r in csv.DictReader(lines):
        total += 1
        # only well tested, well liked puzzles
        if int(r['Popularity']) < 80 or int(r['NbPlays']) < 200 or int(r['RatingDeviation']) > 90:
            continue
        rating = int(r['Rating'])
        band = max(b for b in BANDS if rating >= b)
        keys = r['Themes'].split()
        opening = (r.get('OpeningTags') or '').split()
        if opening:
            keys.append('op_' + opening[0])
        row = [r['PuzzleId'], r['FEN'], r['Moves'], rating, r['Themes']]
        for k in keys:
            if not all(c.isalnum() or c in '_-' for c in k):
                continue
            seen[k, band] += 1
            cell = cells.setdefault((k, band), [])
            if len(cell) < KEEP:  # reservoir sample
                cell.append(row)
            else:
                i = random.randrange(seen[k, band])
                if i < KEEP:
                    cell[i] = row
    # keep the 40 opening families with the most puzzles
    openings = Counter()
    for (k, band), n in seen.items():
        if k.startswith('op_'):
            openings[k] += n
    keep_openings = {k for k, _ in openings.most_common(40)}
    themes = {}
    for (k, band), rows in cells.items():
        if k.startswith('op_') and k not in keep_openings:
            continue
        themes.setdefault(k, {})[band] = sorted(rows, key=lambda x: x[3])
    os.makedirs(os.path.join(out, 't'), exist_ok=True)
    for k, bands in themes.items():
        with open(os.path.join(out, 't', k + '.json'), 'w') as f:
            json.dump(bands, f, separators=(',', ':'))
    index = {'built': datetime.date.today().isoformat(), 'database': total,
             'themes': {k: {b: len(v) for b, v in sorted(bands.items())} for k, bands in sorted(themes.items())}}
    with open(os.path.join(out, 'index.json'), 'w') as f:
        json.dump(index, f, separators=(',', ':'))
    print(total, 'puzzles read,', len(themes), 'themes,', sum(len(v) for t in themes.values() for v in t.values()), 'entries kept')

def publish():
    """Runs on GitHub: download the database, sort it, push the result to the puzzle-data branch."""
    out = os.path.join(os.environ['RUNNER_TEMP'], 'out')
    curl = subprocess.Popen(['curl', '-sSfL', 'https://database.lichess.org/lichess_db_puzzle.csv.zst'], stdout=subprocess.PIPE)
    zstd = subprocess.Popen(['zstd', '-dc'], stdin=curl.stdout, stdout=subprocess.PIPE, text=True, encoding='utf-8')
    curl.stdout.close()
    build(zstd.stdout, out)
    if zstd.wait() or curl.wait():
        sys.exit('Download failed')
    remote = 'https://x-access-token:%s@github.com/%s' % (os.environ['TOKEN'], os.environ['GITHUB_REPOSITORY'])
    git = lambda *a: subprocess.run(['git', '-C', out, '-c', 'user.name=puzzle-bot', '-c', 'user.email=puzzle-bot@users.noreply.github.com', *a], check=True)
    git('init', '-q', '-b', 'puzzle-data')
    git('add', '.')
    git('commit', '-qm', 'Puzzle library from database.lichess.org (CC0)')
    git('push', '-qf', remote, 'puzzle-data')

if __name__ == '__main__':
    if len(sys.argv) > 1:
        build(sys.stdin, sys.argv[1])
    else:
        publish()
