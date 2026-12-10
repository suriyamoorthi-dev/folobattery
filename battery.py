"""Battery fleet: pack registry, reading history (SQLite), SOH model, degradation analytics, cell map."""
import csv, io, math, random
from datetime import date, datetime, timedelta
from flask import Blueprint, Response, jsonify, request
import db

bp = Blueprint('battery', __name__)

# ---------------------------------------------------------------- SOH model (unchanged maths)
BIAS = {'gru': .002, 'lstm': -.006, 'transformer': .005}
MAE = {'gru': .0098, 'lstm': .0149, 'transformer': .015}

def b_predict(x, model='gru'):
    model = model if model in BIAS else 'gru'
    v, T, ir, cyc = (float(x.get(k, d)) for k, d in (('v', 3.72), ('T', 30.2), ('ir', .095), ('cyc', .25)))
    soh = .5 * (.8 + (v - 3.55) / .3 * .2) + .25 * (1 - (ir - .05) * 1.6) + .25 * (1 - .22 * cyc) - max(0, T - 35) * .002 + BIAS[model]
    soh = max(.5, min(1, soh))
    status = 'Excellent' if soh > .9 else 'Good' if soh > .85 else 'Fair' if soh > .8 else 'End of life'
    return dict(soh_predicted=round(soh, 4), health_status=status, confidence='High' if 3.35 < v < 3.95 and ir < .19 else 'Medium',
                remaining_cycles=max(0, round((soh - .8) / .00055)), model_version='1.0.0')

def b_x(d):
    c = (d.get('cycles') or [None])[-1]
    if c: return dict(v=c.get('voltage_mean', 3.72), T=c.get('temperature_mean', 30.2), ir=c.get('internal_resistance_est', .095), cyc=c.get('cycle_number_norm', .25))
    return d

# ---------------------------------------------------------------- helpers
def num(v, lo, hi, name):
    try: x = float(v)
    except (TypeError, ValueError): raise ValueError(f'{name} must be a number')
    if not (lo <= x <= hi): raise ValueError(f'{name} must be between {lo} and {hi}')
    return x

def grade(s): return 'A' if s >= .92 else 'B' if s >= .86 else 'C' if s >= .80 else 'D' if s >= .70 else 'E'

def soh_of(r, rated):
    """Measured SOH if the reading has one, otherwise the model prediction from voltage / temperature / resistance / cycle."""
    if r.get('soh_measured') is not None: return float(r['soh_measured'])
    return b_predict(dict(v=r['voltage'] or 3.72, T=r['temperature'] or 30, ir=r['ir'] or .095, cyc=min(1, r['cycle'] / max(1, rated))))['soh_predicted']

def fit(points):
    """Least-squares slope of SOH per cycle (negative = fading). None if not enough spread."""
    n = len(points)
    if n < 3: return None
    mx, my = sum(p[0] for p in points) / n, sum(p[1] for p in points) / n
    sxx = sum((p[0] - mx) ** 2 for p in points)
    return None if sxx == 0 else sum((p[0] - mx) * (p[1] - my) for p in points) / sxx

def forecast(soh, rate, upto=1000, step=50):
    return [[n, round(max(.5, soh - rate * n * (1 + n / 4000)), 4)] for n in range(0, upto + 1, step)]

def analyse(pack, rd):
    rd = sorted(rd, key=lambda r: r['cycle'])
    rated = pack['rated_cycles'] or 1500
    if not rd:
        return dict(empty=True, grade='-', soh=None, rated=rated, alerts=[], points=[], forecast=[])
    pts = [(r['cycle'], soh_of(r, rated)) for r in rd]
    first, last, soh = rd[0], rd[-1], pts[-1][1]
    slope = fit(pts)
    expected = .2 / rated                                       # 20% fade over rated life
    rate = -slope if slope is not None and slope < 0 else expected  # SOH lost per cycle
    to80 = 0 if soh <= .8 else min(20000, math.ceil((soh - .8) / rate))
    days = None
    try:
        d0, d1 = date.fromisoformat(first['day']), date.fromisoformat(last['day'])
        if d1 > d0 and last['cycle'] > first['cycle']: days = (d1 - d0).days
    except (TypeError, ValueError): pass
    cpd = (last['cycle'] - first['cycle']) / days if days else .8   # cycles per day
    cpd = max(.05, cpd)
    eol_days = round(to80 / cpd)
    try: eol_date = (date.fromisoformat(last['day']) + timedelta(days=eol_days)).isoformat()
    except (TypeError, ValueError): eol_date = None
    ir0, ir1 = first['ir'], last['ir']
    ir_growth = round((ir1 / ir0 - 1) * 100, 1) if ir0 and ir1 else None
    alerts = []
    def add(sev, title, detail): alerts.append(dict(severity=sev, title=title, detail=detail))
    if soh < .7: add('Critical', 'State of health below 70%', 'Pack is far past vehicle end-of-life. Plan replacement or second-life reuse.')
    elif soh < .8: add('High', 'End-of-life threshold reached (80%)', 'Capacity is below the usual 80% vehicle end-of-life line. Schedule a capacity test.')
    elif soh < .86: add('Medium', 'Approaching end of life', f'About {to80} cycles (~{round(eol_days / 365, 1)} years) left until 80% SOH.')
    if last['temperature'] is not None and last['temperature'] > 45: add('High', 'High operating temperature', f"Last reading {last['temperature']:.0f} °C. Check coolant loop, fans and fast-charge habits.")
    elif last['temperature'] is not None and last['temperature'] > 38: add('Medium', 'Running warm', f"Last reading {last['temperature']:.0f} °C is above the 38 °C comfort zone.")
    if ir_growth is not None and ir_growth > 60: add('High', 'Internal resistance up %d%%' % ir_growth, 'Strong resistance growth means weaker power delivery and more heat. Inspect connections and cells.')
    elif ir_growth is not None and ir_growth > 30: add('Medium', 'Internal resistance up %d%%' % ir_growth, 'Resistance is rising faster than normal ageing.')
    if slope is not None and -slope > expected * 1.8: add('High', 'Fast capacity fade', f'Losing {(-slope) * 100 * 100:.2f}% SOH per 100 cycles, about {(-slope) / expected:.1f}x the rated-life rate.')
    if last['cycle'] > rated: add('Medium', 'Rated cycle life exceeded', f"{last['cycle']} cycles against a rated {rated}.")
    sev = {a['severity'] for a in alerts}
    action = ('Replace or repurpose now' if soh < .7 else 'Capacity test and replacement planning' if soh < .8 else
              'Monitor closely, avoid frequent DC fast charging' if 'High' in sev else 'Healthy, keep routine monitoring')
    second = ('Recycle / material recovery' if soh < .6 else 'Good for stationary storage (second life)' if soh < .8 else
              'Keep in vehicle service')
    return dict(empty=False, soh=round(soh, 4), grade=grade(soh), cycle=last['cycle'], rated=rated, fadePct=round((1 - soh) * 100, 1),
                ratePer100=round(rate * 100 * 100, 3), cyclesTo80=to80, yearsTo80=round(eol_days / 365, 1), eolDate=eol_date,
                cyclesPerDay=round(cpd, 2), irGrowth=ir_growth, lastTemp=last['temperature'], lastDay=last['day'],
                predicted=b_predict(dict(v=last['voltage'] or 3.72, T=last['temperature'] or 30, ir=last['ir'] or .095, cyc=min(1, last['cycle'] / rated)))['soh_predicted'],
                alerts=alerts, action=action, secondLife=second,
                points=[[c, round(s, 4)] for c, s in pts], forecast=forecast(soh, rate, upto=max(300, min(3000, int(to80 * 1.3) + 100)), step=max(10, int(max(300, min(3000, to80 * 1.3 + 100)) / 40))),
                health=round(soh * 100, 1))

def pack_with_stats(p):
    rd = db.rows('SELECT * FROM readings WHERE pack_id=? ORDER BY cycle', (p['id'],))
    a = analyse(p, rd)
    return dict(p, stats={k: v for k, v in a.items() if k not in ('points', 'forecast')}, n=len(rd))

# ---------------------------------------------------------------- demo data
DEMO = [  # name, chem, kWh, rated, vehicle, cycles, fade/cycle, base temp, r0, ir growth
    ('Pack A', 'NMC', 30.2, 1500, 'Tata Nexon EV', 520, .000115, 30, .062, 1.1),
    ('Pack B', 'NMC', 50.3, 1500, 'MG ZS EV', 900, .000135, 32, .064, 1.3),
    ('Pack C', 'LFP', 60.5, 3000, 'BYD Atto 3', 640, .000075, 29, .060, .6),
    ('Pack D', 'NMC', 40.0, 1500, 'Delivery van', 1280, .000185, 44, .066, 2.4),
    ('Pack E', 'LFP', 200.0, 3000, 'City bus', 2350, .000085, 36, .063, .9),
    ('Pack F', 'NMC', 24.0, 1200, 'Retired test pack', 1380, .00025, 39, .068, 3.2)]

def seed_demo():
    today = date.today()
    for i, (name, chem, kwh, rated, veh, cyc, fade, temp, r0, rg) in enumerate(DEMO):
        rng = random.Random(100 + i)
        days = int(cyc / 1.1)
        start = today - timedelta(days=days)
        pid = db.run('INSERT INTO packs(name,chemistry,capacity_kwh,rated_cycles,vehicle,installed) VALUES(?,?,?,?,?,?)',
                     (f'{veh} · {name}', chem, kwh, rated, veh, start.isoformat()))
        out = []
        for k in range(0, 21):
            c = round(cyc * k / 20)
            soh = max(.5, 1 - fade * c * (1 + c / 5000) + rng.gauss(0, .003))
            out.append((pid, (start + timedelta(days=round(days * k / 20))).isoformat(), c,
                        round(3.60 + .22 * soh + rng.gauss(0, .006), 3), round(temp + rng.gauss(0, 1.6), 1),
                        round(r0 * (1 + (1 - soh) * rg * .7) + rng.gauss(0, .0015), 4), round(soh, 4)))
        db.many('INSERT INTO readings(pack_id,day,cycle,voltage,temperature,ir,soh_measured) VALUES(?,?,?,?,?,?,?)', out)

def ensure_demo():
    if not db.one('SELECT id FROM packs LIMIT 1'): seed_demo()

# ---------------------------------------------------------------- API
def err(msg, code=400): return jsonify(error=msg), code

def pack_fields(d, base=None):
    b = base or {}
    name = str(d.get('name', b.get('name', ''))).strip()[:80]
    if not name: raise ValueError('Name is required')
    chem = str(d.get('chemistry', b.get('chemistry', 'NMC'))).upper()
    if chem not in ('NMC', 'LFP', 'NCA', 'LTO', 'OTHER'): raise ValueError('Chemistry must be NMC, LFP, NCA, LTO or OTHER')
    kwh = num(d.get('capacity_kwh', b.get('capacity_kwh', 40)), 1, 2000, 'Capacity (kWh)')
    rated = int(num(d.get('rated_cycles', b.get('rated_cycles', 1500)), 100, 20000, 'Rated cycles'))
    inst = str(d.get('installed', b.get('installed', '')) or '')[:10]
    if inst:
        try: date.fromisoformat(inst)
        except ValueError: raise ValueError('Installed date must be YYYY-MM-DD')
    return (name, chem, kwh, rated, str(d.get('vehicle', b.get('vehicle', '')))[:80], inst)

@bp.get('/api/packs')
def packs_list():
    return jsonify([pack_with_stats(p) for p in db.rows('SELECT * FROM packs ORDER BY id')])

@bp.post('/api/packs')
def packs_add():
    try: f = pack_fields(request.get_json(silent=True) or {})
    except ValueError as e: return err(str(e))
    pid = db.run('INSERT INTO packs(name,chemistry,capacity_kwh,rated_cycles,vehicle,installed) VALUES(?,?,?,?,?,?)', f)
    return jsonify(id=pid)

@bp.get('/api/packs/<int:pid>')
def packs_get(pid):
    p = db.one('SELECT * FROM packs WHERE id=?', (pid,))
    if not p: return err('Pack not found', 404)
    rd = db.rows('SELECT * FROM readings WHERE pack_id=? ORDER BY cycle', (pid,))
    a = analyse(p, rd)
    for r in rd: r['soh'] = round(soh_of(r, p['rated_cycles']), 4)
    return jsonify(pack=p, readings=rd, analysis=a)

@bp.put('/api/packs/<int:pid>')
def packs_edit(pid):
    p = db.one('SELECT * FROM packs WHERE id=?', (pid,))
    if not p: return err('Pack not found', 404)
    try: f = pack_fields(request.get_json(silent=True) or {}, p)
    except ValueError as e: return err(str(e))
    db.run('UPDATE packs SET name=?,chemistry=?,capacity_kwh=?,rated_cycles=?,vehicle=?,installed=? WHERE id=?', f + (pid,))
    return jsonify(ok=True)

@bp.delete('/api/packs/<int:pid>')
def packs_del(pid):
    db.run('DELETE FROM packs WHERE id=?', (pid,)); return jsonify(ok=True)

def reading_fields(d, rated):
    day = str(d.get('day') or date.today().isoformat())[:10]
    try: date.fromisoformat(day)
    except ValueError: raise ValueError('Date must be YYYY-MM-DD')
    soh = d.get('soh_measured')
    soh = None if soh in (None, '') else num(soh, .3, 1.05, 'Measured SOH (0.3 to 1.05)')
    return (day, int(num(d.get('cycle'), 0, 50000, 'Cycle')), num(d.get('voltage'), 2.5, 4.4, 'Cell voltage (V)'),
            num(d.get('temperature'), -30, 90, 'Temperature (°C)'), num(d.get('ir'), .005, 1, 'Internal resistance'), soh)

@bp.post('/api/packs/<int:pid>/readings')
def readings_add(pid):
    p = db.one('SELECT * FROM packs WHERE id=?', (pid,))
    if not p: return err('Pack not found', 404)
    try: f = reading_fields(request.get_json(silent=True) or {}, p['rated_cycles'])
    except ValueError as e: return err(str(e))
    db.run('INSERT INTO readings(pack_id,day,cycle,voltage,temperature,ir,soh_measured) VALUES(?,?,?,?,?,?,?)', (pid,) + f)
    return jsonify(ok=True, soh=round(soh_of(dict(cycle=f[1], voltage=f[2], temperature=f[3], ir=f[4], soh_measured=f[5]), p['rated_cycles']), 4))

@bp.delete('/api/readings/<int:rid>')
def readings_del(rid):
    db.run('DELETE FROM readings WHERE id=?', (rid,)); return jsonify(ok=True)

@bp.get('/api/packs/<int:pid>/readings.csv')
def readings_csv(pid):
    p = db.one('SELECT * FROM packs WHERE id=?', (pid,))
    if not p: return err('Pack not found', 404)
    buf = io.StringIO(); w = csv.writer(buf); w.writerow(['pack', 'day', 'cycle', 'voltage', 'temperature', 'ir', 'soh'])
    for r in db.rows('SELECT * FROM readings WHERE pack_id=? ORDER BY cycle', (pid,)):
        w.writerow([p['name'], r['day'], r['cycle'], r['voltage'], r['temperature'], r['ir'], r['soh_measured'] if r['soh_measured'] is not None else ''])
    return Response(buf.getvalue(), mimetype='text/csv', headers={'Content-Disposition': 'attachment; filename=pack-%d-readings.csv' % pid})

@bp.post('/api/packs/import')
def packs_import():
    """CSV columns: pack, cycle, voltage, temperature, ir  (optional: day, soh, chemistry, capacity_kwh)."""
    f = request.files.get('file')
    if not f: return err('No file uploaded')
    text = f.read(2_000_000).decode('utf-8-sig', 'ignore')
    added = bad = 0; ids = {}
    for r in csv.DictReader(io.StringIO(text)):
        r = {(k or '').strip().lower(): (v or '').strip() for k, v in r.items()}
        name = r.get('pack', '')[:80]
        try:
            if not name: raise ValueError
            if name not in ids:
                e = db.one('SELECT id FROM packs WHERE name=?', (name,))
                ids[name] = e['id'] if e else db.run('INSERT INTO packs(name,chemistry,capacity_kwh,rated_cycles) VALUES(?,?,?,?)',
                    (name, (r.get('chemistry') or 'NMC').upper()[:5] if (r.get('chemistry') or 'NMC').upper() in ('NMC', 'LFP', 'NCA', 'LTO', 'OTHER') else 'NMC', float(r.get('capacity_kwh') or 40), 1500))
            rf = reading_fields(dict(r, soh_measured=r.get('soh')), 1500)
            db.run('INSERT INTO readings(pack_id,day,cycle,voltage,temperature,ir,soh_measured) VALUES(?,?,?,?,?,?,?)', (ids[name],) + rf); added += 1
        except (ValueError, TypeError): bad += 1
    return jsonify(ok=True, added=added, skipped=bad, packs=len(ids))

@bp.get('/api/packs/<int:pid>/cells')
def packs_cells(pid):
    """Per-cell voltage and temperature map (6 x 3 x 4 = 72 cells, same order as the 3D model).
    Estimated: spread grows with pack ageing; replace with real BMS cell data when you have it."""
    p = db.one('SELECT * FROM packs WHERE id=?', (pid,))
    if not p: return err('Pack not found', 404)
    rd = db.rows('SELECT * FROM readings WHERE pack_id=? ORDER BY cycle', (pid,))
    if not rd: return jsonify(error='No readings yet')
    last = rd[-1]; soh = soh_of(last, p['rated_cycles'])
    rng = random.Random(pid * 7919 + last['cycle'])
    vm, tm = last['voltage'] or 3.7, last['temperature'] or 30
    sv, st = .004 + (1 - soh) * .09, .5 + (1 - soh) * 6
    weak = {rng.randrange(72) for _ in range(1 + int((1 - soh) * 14))}
    V, T = [], []
    for y in range(4):
        for x in range(6):
            for z in range(3):
                i = (y * 6 + x) * 3 + z
                core = 1 - (abs(x - 2.5) / 2.5 * .5 + abs(z - 1) / 1 * .5)          # middle cells run hotter
                v = vm + rng.gauss(0, sv) - (rng.uniform(.02, .06) * (1 - soh) * 4 if i in weak else 0)
                V.append(round(v, 4)); T.append(round(tm + core * (1 + (1 - soh) * 5) + rng.gauss(0, st * .4), 1))
    mn, mx = min(V), max(V)
    return jsonify(v=V, t=T, vMean=round(sum(V) / 72, 4), tMean=round(sum(T) / 72, 1), deltaMv=round((mx - mn) * 1000),
                   weakest=V.index(mn), hottest=T.index(max(T)), estimated=True, cycle=last['cycle'])

@bp.get('/api/battery/fleet')
def fleet():
    ps = [pack_with_stats(p) for p in db.rows('SELECT * FROM packs ORDER BY id')]
    live = [p for p in ps if not p['stats'].get('empty')]
    ev = [dict(a, pack=p['name'], packId=p['id']) for p in live for a in p['stats']['alerts']]
    order = {'Critical': 0, 'High': 1, 'Medium': 2, 'Low': 3}
    ev.sort(key=lambda a: order.get(a['severity'], 9))
    g = {k: sum(p['stats']['grade'] == k for p in live) for k in 'ABCDE'}
    return jsonify(packs=len(ps), avgSoh=round(sum(p['stats']['soh'] for p in live) / len(live) * 100, 1) if live else None,
                   grades=g, attention=sum(p['stats']['soh'] < .8 or any(a['severity'] in ('High', 'Critical') for a in p['stats']['alerts']) for p in live),
                   alerts=ev, secondLife=sum(.6 <= p['stats']['soh'] < .8 for p in live), kwh=round(sum(p['capacity_kwh'] for p in ps), 1))

@bp.post('/api/battery/reset-demo')
def reset_demo():
    db.run('DELETE FROM packs'); seed_demo(); return jsonify(ok=True)
