"""Refresh the public location and identifier data. Does not read any saves.

Usage: npm run catalog [-- --refresh]
The cached downloads are ignored by Git. Only data is extracted. No downloaded
JavaScript or Python is executed, bundled, or needed to run the map.
"""
import argparse
import collections
import concurrent.futures
import csv
import gzip
import json
import re
import struct
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'data'
MAP = 'https://jeanropke.github.io/GTAVIMap/'
HASHES = 'https://raw.githubusercontent.com/NotHGM/gta6-hash-database/03a652551bd2a8e1a9cc08620b475f93b19c81b4/data/save/'
RESEARCH = 'https://raw.githubusercontent.com/NotHGM/save-garage/bdf5ee11473de15ad15945500dda6b21f650323a/engine/carddata.py'

def read(path, url=None):
    dest = args.cache / path
    if args.refresh or not dest.exists():
        dest.parent.mkdir(parents=True, exist_ok=True)
        for attempt in range(3):
            try:
                with urllib.request.urlopen(url or MAP + path, timeout=45) as response:
                    data = response.read()
                dest.write_bytes(data)
                break
            except OSError:
                if attempt == 2:
                    raise
                time.sleep(2)
    return dest.read_text(encoding='utf8')

def encoded(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'))

def write(name, obj):
    (OUT / (name + '.json')).write_text(json.dumps(obj, indent=2, ensure_ascii=False) + '\n')

def get_tables(main):
    # GTAVIMap publishes its map-key : game-ID tables as literals inside a data chunk.
    # Accept only the literal shapes. A change to the publisher's format fails the refresh.
    chunk = re.search(r'gtavi-save-index-[\w-]+\.js', main)[0]
    payload = read('assets/' + chunk)
    tables = {}
    parts = list(re.finditer(r'\b(\w+)=(?=\{|\[|JSON.parse)', payload))
    for start, end in zip(parts, parts[1:]):
        data = payload[start.end():end.start()-1]
        if data.startswith('JSON.parse(`'):
            data = data.split('`')[1]
        else:
            data = data.replace('`', '"').replace('!0', 'true').replace('!1', 'false')
            data = re.sub(r'([{,])(\w+):',r'\1"\2":', data)
            data = re.sub(r'"([\da-f.]+)"\.split\("\."\)', lambda m: encoded(m[1].split('.')), data)
        tables[start[1]] = json.loads(data)
    idx = {name: tables[ref] for name, ref in re.findall(r'(\w+):(\w+)\b',payload[parts[-1].end():]) if ref in tables}
    # Numeric pocket-item / pickup key pairs only. Includes all card variants.
    pairs = re.findall(r'\(0x([0-9a-f]{8}), 0x([0-9a-f]{8}),', read('carddata.py', RESEARCH))
    card_keys = {h for cat, d in idx['inventory'].items() if cat.startswith('native_cards_') for h in d.values()}
    assert len(pairs) == len(card_keys) == len({i for k,i in pairs}) == 480
    assert card_keys == {key for key,item in pairs}
    assert sum(len(set(ids.values())) for cat,ids in idx['inventory'].items() if cat.startswith('native_waink_')) == 108
    out = {'pocketCards': {item:key for key,item in pairs}, 'inventory': idx['inventory'],
           'watches': idx['inventoryTotals']['native_luxury_watches'], 'treasures': idx['sets']['native_kentons_treasures']}
    # Four multi-coin digs at Nuestra Señora del Ocio. The regular
    # golddoubloonlocation keys describe the separate open-world pickups.
    out['delOcioCoins'] = [joaat(f'kentontreasurehunterchartercoins{i:03d}') for i in range(1,5)]
    for tag in ['stunts','robberies','operations']:
        out[tag] = {key:(ref[0] if tag == 'stunts' else ref) for items in idx[tag].values() for key,ref in items.items()}
    for tag in ['scoopContainers','hoops','meditations','racingTrials','rangeLevels','poolTables','drones','wymanCars','robberyTargets','raceSeries']:
        out[tag] = idx[tag]
    return out

def read_layers(manifest):
    def load(source):
        path = source['path']
        assert re.fullmatch(r'data/gtavi/[\w-]+\.json', path)
        return json.loads(read(path))
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        return list(zip(manifest, pool.map(load, manifest)))

def get_icons(main, datasets, cats, keys):
    # The published category metadata includes a few shared categories with
    # different artwork, and individual locations can override either one.
    literal, = (v for v in re.findall(r'JSON\.parse\(`([^`]+)`\)', main) if '"sprite":' in v)
    styles = json.loads(literal)
    palette = dict(re.findall(r'(\w+):`(#[0-9a-fA-F]{6})`', main[:main.index(literal)].rsplit('{', 1)[1]))
    def color(key):
        value = palette.get(key, key)
        assert re.fullmatch('#[0-9a-fA-F]{6}', value), key
        return value
    categories, markers, artwork = {}, {}, {}
    for _,groups in datasets:
        for group in groups:
            cat = group['key']
            def icon(name):
                style = styles.get(name, {})
                sprite = style.get('sprite', name)
                assert re.fullmatch('[a-zA-Z0-9_-]+', sprite)
                result = {'sprite': sprite}
                if 'background' in style:
                    assert re.fullmatch('[a-zA-Z0-9_-]+', style['background'])
                    result['background'] = style['background']
                    result['fill'] = color(style['backgroundColor'])
                tint = group.get('color', style.get('foregroundColor'))
                if tint:
                    result['tint'] = color(tint)
                for option in ('scale', 'backgroundScale'):
                    if option in style:
                        result[option] = style[option]
                size = group['scale'] / 0.46875
                if size != 1:
                    result['size'] = round(size, 4)
                code = name
                if name in artwork and artwork[name] != result:
                    code += '_' + cat
                artwork[code] = result
                return code
            for marker in group['markers']:
                key = marker['key']
                if key not in keys or marker.get('hidden'):
                    continue
                if cat not in categories:
                    categories[cat] = icon(group['icon'])
                code = icon(marker.get('icon', group['icon']))
                if code != categories[cat]:
                    markers[key] = code
    assert categories.keys() == cats.keys()
    assert len(styles) > 50 and categories['native_cocaine_flamingos'] == 'cocaine_flamingos_blip'
    write('icons', {'categories':categories, 'markers':markers, 'artwork':artwork})
    print(f'{len(categories)} icon assignments, {len(markers)} individual overrides, {len(artwork)} styles')

def get_locations(datasets, en):
    categories, group_names = {}, {}
    marker_keys = set()
    def loc(code,field='name'):
        return en.get('base.' + code + '.' + field,'').strip()
    for source,groups in datasets:
        for g in groups:
            group,cat = g['group'],g['key']
            name_key = g.get('i18nKey',cat)
            group_names[group] = loc(group) or group.replace('native_vehicle_', '').replace('_',' ').title()
            title = loc(name_key) or loc(cat)
            assert title, cat
            category = categories.setdefault(cat, {'group':group,'name':title,'points':[]})
            description = loc(name_key,'desc') or loc(source.get('defaultDescriptionI18nKey',''),'desc')
            if description and description != title:
                category['description'] = description
            for marker in g['markers']:
                if marker.get('hidden'):
                    continue
                key = marker['key']
                assert key not in marker_keys, key
                marker_keys.add(key)
                anchor = marker.get('mapAnchor', marker)
                entry = [key, round(anchor['x'],2), round(anchor['y'],2),round(anchor['z'],2)]
                detail = {}
                label = loc(key) or loc(name_key,'marker_name')
                if label and label != title:
                    detail['label'] = label
                hint = loc(key,'hint') or loc(key,'desc') or loc(marker.get('descriptionI18nKey',''),'desc')
                if hint and hint != description:
                    detail['hint'] = hint
                image = marker.get('screenshot')
                if image:
                    photos = image if isinstance(image,list) else [image]
                    detail['images'] = [p.removeprefix('media/gtavi/') for p in photos if isinstance(p,str) and p.startswith('media/gtavi/')]
                tasks = [[i['key'], en.get(i.get('labelI18nKey')) or i.get('label') or loc(i['key']) or section['kind'].title()]
                         for section in marker.get('checklist',[]) for i in section.get('items',[])]
                if tasks:
                    detail['tasks'] = tasks
                if 'doorCode' in marker:
                    detail['code'] = str(marker['doorCode'])
                if detail:
                    entry.append(detail)
                category['points'].append(entry)
    # One line per point keeps diffs legible without thousands of lines of whitespace.
    categories = {k:v for k,v in categories.items() if v['points']}
    with (OUT / 'locations.json').open('w') as file:
        file.write('{\n')
        for i,(key,c) in enumerate(categories.items()):
            if i:
                file.write(',\n')
            points = c.pop('points')
            file.write(encoded(key) + ':' + encoded(c)[:-1] + ',"points":[\n')
            file.write(',\n'.join(map(encoded,points)) + '\n]}')
        file.write('\n}\n')
    write('groups',group_names)
    print(f'{len(categories):,} layers, {len(marker_keys):,} map locations')
    return categories,marker_keys

def joaat(text):
    n = 0
    for char in text.lower().encode():
        n = ((n + char) * 1025) & 0xffffffff
        n ^= n >> 6
    n = (n*9) & 0xffffffff
    return f'{((n ^ (n>>11))*32769) & 0xffffffff:08x}'

def compendium(main,en,cats):
    def tsv(name):
        return list(csv.DictReader(read('hashes/'+name+'.tsv', HASHES+name+'.tsv').splitlines(),delimiter='\t'))
    text = {row['hash']:row['game_text'] for row in tsv('text_ids')
            if row['game_text'] and not row['name'].startswith('clothing_')}
    vehicles,animals = {},{}
    for row in tsv('vehicle_compendium'):
        ident = row['compendium_key']
        cat = 'native_vehicle_model_' + joaat(row['model'])
        # Only link a model to spawns if the evidence establishes an exact match.
        link = cat if cat in cats and row['key_grade']=='confirmed' else None
        vehicles[ident] = [text.get(ident) or (cats[link]['name'] if link else row['model'].title()),link]
    species = {k:en['ui.wildlife.'+k] for k in sorted(set(re.findall(r'data/gtavi/wildlife/(\w+)\.json',main))) if 'ui.wildlife.'+k in en}
    titles = collections.defaultdict(list)
    for code,title in species.items():
        titles[title.casefold()].append(code)
    regions = {}
    compact = lambda s: re.sub('[^a-z0-9]', '', s.lower())
    titles_by_key = {compact(r['name']):r['name'] for r in json.loads((OUT / 'districts.json').read_text())}
    for row in tsv('stat_qualifiers'):
        if row['name'].startswith('region_'):
            key = row['name'].removeprefix('region_')
            label = {'richardbarebonenationalpark':'Richard Barebone National Park','kalaga':'Kalaga'}.get(key)
            title = titles_by_key.get(compact(key))
            if title or label:
                regions[row['hash']] = title or label
        prefix = 'discoverable_name_'
        # Unnamed keys may still have a game-text label, e.g. special vehicles.
        # They provide display names only, no link to a specific spawn.
        if not row['name'] and row['game_label']:
            text.setdefault(row['hash'], row['game_label'])
        if row['name'].startswith(prefix):
            key = row['name'][len(prefix):]
            label = row['game_label'] or species.get(key) or key.replace('_',' ').title()
            exact = titles[label.casefold()]
            link = key if key in species else exact[0] if len(exact) == 1 else None
            animals[row['hash']] = [label,link]
    print(f"{len(species)} wildlife layers, {len(vehicles)} vehicle IDs, {len(animals)} animal IDs")
    write('discoveries',{'vehicles':vehicles,'animals':animals,'species':species,'labels':text,'regions':regions})

def roads(main):
    def source(kind):
        chunk = re.search('road-'+kind+r'-[\w-]+\.json',main)[0]
        return json.loads(read('roads.json' if kind=='graph' else 'shapes.json', MAP+'assets/'+chunk))
    nodes = source('graph')['regions']['main']['nodes']
    shapes = source('shapes')
    assert shapes['nodeCount']==len(nodes) and len(nodes)<65535
    # Directed routing graph with half-metre coordinates, including the intervening curves.
    data=bytearray(struct.pack('<HI',len(nodes),len(shapes['shapes'])))
    for x,y,z,edges in nodes:
        data.extend(struct.pack('<hhB',round(x*2),round(y*2),len(edges)))
        for edge in edges:
            data.extend(struct.pack('<HB',edge//2,edge%2))
    for start,end,via in shapes['shapes']:
        data.extend(struct.pack('<HHH',start,end,len(via)))
        for x,y,z in via:
            data.extend(struct.pack('<hh',round(x*2),round(y*2)))
    (OUT/'roads.gz').write_bytes(gzip.compress(bytes(data),mtime=0))
    print(f"{len(nodes):,} road nodes, {len(shapes['shapes']):,} curves")

if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--cache',type=Path,default=ROOT / '.cache' / 'catalog')
    cli.add_argument('--refresh',action='store_true')
    cli.add_argument('--icons-only',action='store_true',help='Refresh artwork references for the installed catalogue')
    args = cli.parse_args()
    OUT.mkdir(exist_ok=True)
    entry = re.search(r'src="./(assets/index-[\w-]+\.js)"',read('index.html',MAP))[1]
    main = read('published.js',MAP+entry)
    datasets = read_layers(json.loads(read('data/datasets.json'))['datasets'])
    if args.icons_only:
        cats = json.loads((OUT / 'locations.json').read_text())
        get_icons(main, datasets, cats, {p[0] for c in cats.values() for p in c['points']})
        raise SystemExit
    links = get_tables(main)
    en = json.loads(read('locales/en.json'))
    cats,keys = get_locations(datasets, en)
    get_icons(main, datasets, cats, keys)
    for group,entries in links['inventory'].items():
        assert entries.keys() <= keys, group
    write('links',links)
    write('districts',[{'name':r['title'],'x':r['x'],'y':r['y'],'zoom':r['minZoom']-8}
        for r in json.loads(read('data/gtavi/regions.json'))[0]['markers'] if r['title']!='Leonida'])
    tile_versions = json.loads(read('data/tile-versions.json'))
    write('tiles',tile_versions['versions'][tile_versions['latest']])
    compendium(main,en,cats)
    roads(main)
