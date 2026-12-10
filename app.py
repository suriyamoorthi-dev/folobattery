"""FoloCharge DMS + Battery Digital Twin, a pure Flask site (no React)."""
import csv, io, math, os
from collections import Counter, defaultdict
from datetime import datetime, timedelta
from flask import Flask, Response, jsonify, render_template, request
import db
from battery import bp as battery_bp, b_predict, b_x, MAE, ensure_demo

app = Flask(__name__)
BASE = os.path.dirname(os.path.abspath(__file__))
SEV = {'Low': 1, 'Medium': 2, 'High': 3, 'Critical': 4}
COST = {'avgSessionValue': 300.0, 'sessionsPerDay': 20.0}

# ---------------------------------------------------------------- fault rules
def R(t, sev, dt, kws, num, desc, root, impact, fix):
    return dict(type=t, severity=sev, downtime=dt, kws=kws, num=num, description=desc, rootCause=root, impact=impact, resolution=fix)

RULES = [
    R('Overcurrent', 'High', 4, ['overcurrent', 'over current', 'current limit'], lambda r: (r['current'] or 0) > 80,
      'Current exceeded safe operating limits during charging', 'Vehicle BMS requesting excessive current, or faulty current sensor',
      'Session terminated to protect equipment', 'Electrician to inspect current sensors and wiring. Check vehicle BMS compatibility.'),
    R('Overvoltage', 'High', 6, ['overvoltage', 'over voltage', 'voltage high'], lambda r: (r['voltage'] or 0) > 500,
      'Voltage exceeded maximum threshold', 'Grid voltage fluctuation or internal regulator malfunction',
      'Immediate shutdown to protect electronics', 'Vendor support. Check grid stability and voltage regulation circuits.'),
    R('Low grid voltage', 'Medium', 2, ['low voltage', 'under voltage', 'voltage drop', 'grid voltage'], lambda r: r['voltage'] is not None and r['voltage'] < 200,
      'Input grid voltage fell below minimum', 'Utility instability, transformer issues or heavy local load',
      'Charging paused until voltage stabilises', 'Monitor grid voltage, contact utility, consider a voltage stabiliser.'),
    R('Overheating', 'High', 3, ['overheat', 'over heat', 'temperature', 'thermal'], lambda r: (r['temperature'] or 0) > 70,
      'Internal temperature exceeded safe limits', 'Poor cooling, blocked ventilation, high ambient temperature or continuous high power',
      'Thermal protection stopped charging', 'Check cooling fans and ventilation, clean filters, ensure spacing around the charger.'),
    R('BMS communication mismatch', 'Medium', 2, ['bms', 'battery management', 'communication', 'protocol', 'handshake'], None,
      'Communication with vehicle BMS failed', 'Incompatible protocol, damaged cable or vehicle BMS software issue',
      'Charging cannot start or stops mid-session', 'Check cable, update firmware, test with other vehicles.'),
    R('OCPP network disconnect', 'Medium', 1, ['ocpp', 'network', 'disconnect', 'offline', 'connection lost'], lambda r: 'offline' in r['ocppStatus'].lower(),
      'Lost connection to the central system', 'Internet issue, router malfunction or backend downtime',
      'Charger offline, cannot authorise or report', 'Check internet and router, verify backend, try a local reset.'),
    R('Power module failure', 'Critical', 24, ['power module', 'converter', 'hardware fail', 'module fail'], None,
      'Power conversion module stopped working', 'AC-DC converter failure, damaged power electronics or control board fault',
      'Charger fully non-operational', 'Vendor support immediately; hardware replacement needed.'),
    R('Vehicle-side abort', 'Low', 0, ['evdisconnected', 'ev disconnect', 'user stop', 'vehicle abort', 'remote stop'], None,
      'Session ended by vehicle or user', 'User stopped charging or vehicle reached target', 'Normal operation, no equipment issue', 'No action required.'),
    R('Emergency stop', 'Critical', 1, ['emergency', 'e-stop', 'estop'], None,
      'Emergency stop button activated', 'Safety concern or accidental activation', 'Immediate power cutoff', 'Inspect site, reset the button, electrician if needed.'),
    R('Contactor stuck', 'Critical', 8, ['contactor', 'relay stuck', 'relay fail'], None,
      'Main contactor failed to open or close', 'Mechanical wear, coil failure or welded contacts', 'Cannot safely control power delivery', 'Vendor support; contactor replacement by a technician.'),
    R('Repeated soft restarts', 'Medium', 4, ['restart', 'reboot', 'watchdog', 'reset'], None,
      'Multiple automatic restart cycles', 'Software bug, intermittent hardware fault or unstable supply', 'Unreliable operation', 'Update firmware; vendor diagnostics if it persists.'),
]

CORR = {
    'Overheating': [(['Overcurrent', 'Power module failure'], 85), (['Repeated soft restarts'], 70)],
    'Overcurrent': [(['Overheating', 'Power module failure'], 80), (['Contactor stuck'], 60)],
    'Overvoltage': [(['Low grid voltage', 'Power module failure'], 75), (['Overcurrent'], 65)],
    'Low grid voltage': [(['Overvoltage', 'Repeated soft restarts'], 70)],
    'OCPP network disconnect': [(['Repeated soft restarts'], 60)],
    'Power module failure': [(['Overcurrent', 'Overheating', 'Contactor stuck'], 90)],
    'Repeated soft restarts': [(['Power module failure', 'OCPP network disconnect'], 75)],
    'Contactor stuck': [(['Power module failure', 'Overcurrent'], 85)],
    'Emergency stop': [(['Overheating', 'Overcurrent', 'Contactor stuck'], 80)],
}
CHAINS = {
    'Overheating': ('Cooling fan failure or blocked ventilation', 'Internal temperature rises above 70°C', 85, 'Inspect and clean cooling fans, clear ventilation obstructions'),
    'Overcurrent': ('Faulty current sensor or excessive BMS current request', 'Overcurrent protection ends the session', 80, 'Calibrate or replace the current sensor, verify BMS communication'),
    'Power module failure': ('AC-DC converter component degradation', 'Conversion efficiency drops and the module overheats', 90, 'Replace the power module, check capacitor ageing'),
}

# ---------------------------------------------------------------- parsing
def key(k): return ''.join(c for c in (k or '').lower() if c.isalnum())
def fnum(v):
    try: return float(v)
    except (TypeError, ValueError): return None
def ts(s):
    s = (s or '').strip().replace('T', ' ')
    for f in ('%Y-%m-%d %H:%M:%S', '%Y-%m-%d %H:%M', '%d-%m-%Y %H:%M:%S', '%Y-%m-%d'):
        try: return datetime.strptime(s[:19] if '%S' in f else s, f)
        except ValueError: pass
    return None
def rows_of(text): return [{key(k): (v or '').strip() for k, v in r.items() if k} for r in csv.DictReader(io.StringIO(text.lstrip('\ufeff')))]

def parse_logs(text):
    out = []
    for r in rows_of(text):
        e = dict(timestamp=r.get('timestamp', ''), errorCode=r.get('errorcode', ''), chargerId=r.get('chargerid') or 'Unknown',
                 connectorId=r.get('connectorid') or '1', temperature=fnum(r.get('temperature')), voltage=fnum(r.get('voltage')),
                 current=fnum(r.get('current')), ocppStatus=r.get('ocppstatus', ''), stop=r.get('transactionstopreason', ''))
        s = f"{e['errorCode']} {r.get('vendorerror', '')} {e['stop']}".lower()
        for rule in RULES:
            if any(k in s for k in rule['kws']) or (rule['num'] and rule['num'](e)):
                out.append(dict(e, faultType=rule['type'], severity=rule['severity'], downtime=rule['downtime'], description=rule['description'],
                                rootCause=rule['rootCause'], impact=rule['impact'], resolution=rule['resolution'], dt=ts(e['timestamp'])))
                break
    return out

def parse_sessions(text):
    out = []
    for r in rows_of(text):
        out.append(dict(siteId=r.get('siteid') or 'Site', chargerId=r.get('chargerid') or 'Unknown', connectorId=r.get('connectorid') or '1',
                        energy=fnum(r.get('energykwh')) or 0, minutes=fnum(r.get('sessiondurationmin')) or 0,
                        revenue=fnum(r.get('revenueinr')) or 0, start=ts(r.get('starttime'))))
    return out

def read(name):
    with open(os.path.join(BASE, 'data', name), encoding='utf-8') as f: return f.read()

db.init()
def saved(kind, sample):
    r = db.one('SELECT filename, text FROM datasets WHERE kind=? ORDER BY id DESC LIMIT 1', (kind,))
    return (r['filename'] or 'upload', r['text']) if r else ('sample', read(sample))
def keep(kind, filename, text):
    """Persist an upload in SQLite (last 5 per kind are kept) so data survives a server restart."""
    db.run('INSERT INTO datasets(kind, filename, text) VALUES(?,?,?)', (kind, filename, text))
    db.run('DELETE FROM datasets WHERE kind=? AND id NOT IN (SELECT id FROM datasets WHERE kind=? ORDER BY id DESC LIMIT 5)', (kind, kind))
_lf, _lt = saved('logs', 'sample-logs.csv'); _sf, _st = saved('sessions', 'sample-sessions.csv')
STATE = {'faults': parse_logs(_lt), 'sessions': parse_sessions(_st), 'source': _lf}
try:
    import json as _json
    COST.update({k: float(v) for k, v in _json.loads(db.kv_get('cost', '{}')).items() if k in COST})
except (ValueError, TypeError): pass
def faults(): return STATE['faults']
def public(f): return {k: v for k, v in f.items() if k != 'dt'}
def ref_time():
    t = [f['dt'] for f in faults() if f['dt']]
    return max(t) if t else datetime.now()
def hourly(): return COST['avgSessionValue'] * COST['sessionsPerDay'] / 24
def set_cost(src):
    for k in COST:
        v = fnum(src.get(k))
        if v and v > 0: COST[k] = v
    import json
    db.kv_set('cost', json.dumps(COST))

# ---------------------------------------------------------------- intelligence
def sensor_sev(f):
    s = f['severity']
    t, v, c = f['temperature'], f['voltage'], f['current']
    if t is not None: s = 'Critical' if t >= 80 else ('High' if t >= 70 and s != 'Critical' else s)
    if v is not None:
        if v >= 520 or v <= 180: s = 'Critical'
        elif (v >= 500 or v <= 200) and s != 'Critical': s = 'High'
    if c is not None: s = 'Critical' if c >= 100 else ('High' if c >= 80 and s != 'Critical' else s)
    return s

def recurrence_sev(f, group):
    if not f['dt']: return f['severity']
    n = sum(1 for g in group if g['faultType'] == f['faultType'] and g['dt'] and f['dt'] - timedelta(hours=24) <= g['dt'] <= f['dt'])
    return 'Critical' if n >= 5 else 'High' if n >= 3 else 'Medium' if n >= 2 else f['severity']

def enhanced(group):
    out = []
    for f in group:
        a, b = recurrence_sev(f, group), sensor_sev(f)
        out.append(dict(f, severity=a if SEV[a] > SEV[b] else b))
    return out

def by_charger(): 
    g = defaultdict(list)
    for f in faults(): g[f['chargerId']].append(f)
    return g

def health():
    now, res = ref_time(), []
    for cid, grp in by_charger().items():
        fs = enhanced(grp)
        score = 100.0
        for f in fs:
            age = (now - f['dt']).total_seconds() / 86400 if f['dt'] else 0
            score -= {'Critical': 20, 'High': 15, 'Medium': 8, 'Low': 3}[f['severity']] * math.exp(-max(age, 0) / 30)
        score = max(0, min(100, score))
        cnt = Counter(f['severity'] for f in fs)
        risk = 'Critical' if score < 30 or cnt['Critical'] >= 2 else 'High' if score < 50 or cnt['High'] >= 3 or cnt['Critical'] >= 1 else 'Medium' if score < 70 or cnt['Medium'] >= 3 else 'Low'
        types, pats = Counter(f['faultType'] for f in fs), []
        for t, n in types.items():
            if n >= 5: pats.append(f'Critical recurrence: {t} ({n}x)')
            elif n >= 3: pats.append(f'Recurring {t} ({n}x)')
        hot = [f['temperature'] for f in fs if f['temperature'] and f['temperature'] > 70]
        if hot: pats.append(f'Temperature issues (peak {max(hot):.0f}°C)')
        if types['OCPP network disconnect'] >= 2: pats.append(f"Network connectivity problems ({types['OCPP network disconnect']}x)")
        pw = types['Overvoltage'] + types['Low grid voltage'] + types['Power module failure']
        if pw >= 2: pats.append(f'Power supply instability ({pw}x)')
        last = max((f['timestamp'] for f in fs), default='')
        res.append(dict(chargerId=cid, healthScore=round(score, 1), riskLevel=risk, patterns=pats, faultCount=len(fs), lastFault=last,
                        estimatedLoss=round(sum(f['downtime'] for f in fs) * hourly())))
    return sorted(res, key=lambda r: r['healthScore'])

def priority(sev, n):
    if sev == 'Critical' and n >= 3: return 'immediate'
    if sev == 'Critical' or (sev == 'High' and n >= 5): return 'urgent'
    if sev == 'High' or (sev == 'Medium' and n >= 3): return 'scheduled'
    return 'monitor'

def alerts():
    out, now = [], datetime.now()
    days = {'immediate': 1, 'urgent': 3, 'scheduled': 7, 'monitor': 30}
    for cid, grp in by_charger().items():
        fs = enhanced(grp)
        top = Counter(f['faultType'] for f in fs).most_common(1)[0][0]
        sev = max((f['severity'] for f in fs), key=SEV.get)
        present = {f['faultType'] for f in fs}
        related = sorted({c for causes, _ in CORR.get(top, []) for c in causes if c in present and c != top})
        conf = max((c for causes, c in CORR.get(top, []) if present & set(causes)), default=0)
        rule = next(r for r in RULES if r['type'] == top)
        cause, effect, cf, fix = CHAINS.get(top, (rule['rootCause'], rule['description'], 70, rule['resolution']))
        p = priority(sev, len(fs))
        out.append(dict(chargerId=cid, rootFault=top, severity=sev, priority=p, faultCount=len(fs), cause=cause, effect=effect,
                        confidence=max(cf, conf), related=related, resolution=fix,
                        deadline=(now + timedelta(days=days[p])).strftime('%d %b %Y'),
                        estimatedLoss=round(sum({'Critical': 8, 'High': 4, 'Medium': 2, 'Low': .5}[f['severity']] * 120 for f in fs))))
    return sorted(out, key=lambda a: (['immediate', 'urgent', 'scheduled', 'monitor'].index(a['priority']), -a['faultCount']))

def cost():
    now, h = ref_time(), hourly()
    total = day = month = 0.0
    by = defaultdict(lambda: [0.0, 0])
    for f in faults():
        loss = f['downtime'] * h
        total += loss
        if f['dt'] and f['dt'].date() == now.date(): day += loss
        if f['dt'] and (f['dt'].year, f['dt'].month) == (now.year, now.month): month += loss
        by[f['faultType']][0] += loss; by[f['faultType']][1] += 1
    top = sorted(([k, round(v[0]), v[1]] for k, v in by.items()), key=lambda x: -x[1])[:5]
    return dict(params=COST, hourly=round(h), total=round(total), latestDay=round(day), latestMonth=round(month), top=top)

def perf(sessions):
    def group(keyf):
        g = defaultdict(list)
        for s in sessions: g[keyf(s)].append(s)
        return g
    def metrics(ss, conn):
        d = [s['start'] for s in ss if s['start']]
        days = max(1, math.ceil((max(d) - min(d)).total_seconds() / 86400)) if d else 1
        mins, n = sum(s['minutes'] for s in ss), len(ss)
        util = min(100, mins / (conn * 30 * 1440) * 100)
        return dict(revenue=round(sum(s['revenue'] for s in ss)), energy=round(sum(s['energy'] for s in ss), 1), sessions=n,
                    avgRevenue=round(sum(s['revenue'] for s in ss) / n), utilization=round(util, 2), perDay=round(n / days, 2))
    sites, chargers = [], []
    for site, ss in group(lambda s: s['siteId']).items():
        conn = len({(s['chargerId'], s['connectorId']) for s in ss})
        sites.append(dict(site=site, chargers=len({s['chargerId'] for s in ss}), **metrics(ss, conn)))
    for (site, cid), ss in group(lambda s: (s['siteId'], s['chargerId'])).items():
        m = metrics(ss, len({s['connectorId'] for s in ss}))
        cls = 'dead' if m['perDay'] <= 1 else 'underutilized' if m['utilization'] < 10 else 'good' if m['perDay'] >= 5 and m['utilization'] >= 30 else 'low'
        chargers.append(dict(site=site, chargerId=cid, performance=cls, **m))
    return dict(sites=sorted(sites, key=lambda x: -x['revenue']), chargers=sorted(chargers, key=lambda x: -x['revenue']))

def whatif(fr, mr, pm):
    fs, h = faults(), hourly()
    d = [f['dt'] for f in fs if f['dt']]
    span = max(1, math.ceil((max(d) - min(d)).total_seconds() / 86400)) if d else 1
    scale = 30 / span
    base = sum(f['downtime'] for f in fs) * h * scale
    new = base * (1 - fr) * (1 - mr)
    by = defaultdict(float)
    for f in fs: by[f['faultType']] += f['downtime'] * h * scale
    return dict(baseline=round(base), scenario=round(new), savings=round(base - new), net=round(base - new - pm),
                roi=round((base - new - pm) / pm * 100) if pm else None, span=span,
                byType=[[k, round(v), round(v * (1 - fr) * (1 - mr))] for k, v in sorted(by.items(), key=lambda x: -x[1])])

# ---------------------------------------------------------------- battery twin
# ---------------------------------------------------------------- routes
PAGES = [('dashboard', '/', 'Dashboard', 'Overview of faults, health and revenue', '📊'),
         ('faults', '/fault-diagnosis', 'Fault Diagnosis', 'Classify charger log entries into root causes', '🔧'),
         ('cost', '/cost-analysis', 'Cost Analysis', 'Revenue lost to charger downtime', '💰'),
         ('predictive', '/predictive', 'Predictive Failure', 'Charger health scores and at-risk units', '📈'),
         ('whatif', '/what-if', 'What-If Simulator', 'Project savings from fewer faults and faster repairs', '🧪'),
         ('alerts', '/alerts', 'Alert Engine', 'Root-cause chains with action deadlines', '🚨'),
         ('perf', '/performance-analytics', 'Performance Analytics', 'Site and charger revenue and utilisation', '🏢'),
         ('charging', '/charging-lab', 'Charging Curve Lab', 'CC-CV charging: time, energy, cost and range added', '🔌'),
         ('thermal', '/thermal-lab', 'Thermal Lab', 'Heat build-up, cooling and derating in a charging connector or pack', '🌡️'),
         ('drive', '/drive-cycle-lab', 'Drive Cycle & Regen Lab', 'Energy use, regenerative braking and real-world range', '🛣️'),
         ('fleet', '/battery-fleet', 'Battery Fleet', 'Pack registry, SOH history, degradation forecast and cell map', '📦'),
         ('battery', '/battery-twin', 'Battery Twin', 'Battery State-of-Health digital twin', '🔋'),
         ('help', '/help', 'Help & About', 'CSV formats and how the engines work', '❓')]

def page(pid):
    p = next(p for p in PAGES if p[0] == pid)
    return render_template('battery.html' if pid == 'battery' else 'page.html', pid=pid, title=p[2], sub=p[3], icon=p[4], pages=PAGES)
for _p in PAGES:
    app.add_url_rule(_p[1], _p[0], (lambda pid: lambda: page(pid))(_p[0]))

app.register_blueprint(battery_bp)
ensure_demo()

@app.get('/api/ack')
def api_ack(): return jsonify([r['key'] for r in db.rows('SELECT key FROM acks')])
@app.post('/api/ack')
def api_ack_toggle():
    k = str((request.get_json(silent=True) or {}).get('key', ''))[:120]
    if not k: return jsonify(error='key required'), 400
    if db.one('SELECT key FROM acks WHERE key=?', (k,)): db.run('DELETE FROM acks WHERE key=?', (k,))
    else: db.run('INSERT INTO acks(key) VALUES(?)', (k,))
    return api_ack()
@app.get('/api/db/info')
def api_db_info():
    return jsonify(file=os.path.relpath(db.PATH, BASE), kb=round(os.path.getsize(db.PATH) / 1024, 1) if os.path.exists(db.PATH) else 0,
                   packs=db.one('SELECT COUNT(*) n FROM packs')['n'], readings=db.one('SELECT COUNT(*) n FROM readings')['n'],
                   uploads=db.rows('SELECT kind, filename, uploaded_at FROM datasets ORDER BY id DESC LIMIT 8'), acks=db.one('SELECT COUNT(*) n FROM acks')['n'])

@app.get('/api/summary')
def api_summary():
    fs, h = faults(), health()
    ses = STATE['sessions']
    return jsonify(source=STATE['source'], faults=len(fs), critical=sum(f['severity'] == 'Critical' for f in fs),
                   downtime=sum(f['downtime'] for f in fs), atRisk=sum(r['riskLevel'] in ('Critical', 'High') for r in h), chargers=len(h),
                   revenue=round(sum(s['revenue'] for s in ses)), sessions=len(ses), loss=cost()['total'],
                   byType=Counter(f['faultType'] for f in fs).most_common(), bySeverity=Counter(f['severity'] for f in fs),
                   sites=[[s['site'], s['revenue']] for s in perf(ses)['sites']])
@app.get('/api/timeline')
def api_timeline():
    """Faults and downtime per day, for the dashboard timeline chart."""
    d = defaultdict(lambda: [0, 0])
    for f in faults():
        day = f['timestamp'][:10]
        d[day][0] += 1; d[day][1] += f['downtime']
    return jsonify([dict(day=k, faults=v[0], downtime=v[1]) for k, v in sorted(d.items()) if k])
@app.get('/api/faults')
def api_faults(): return jsonify([public(f) for f in sorted(faults(), key=lambda f: f['timestamp'], reverse=True)])
@app.get('/api/faults.csv')
def api_faults_csv():
    buf = io.StringIO(); w = csv.writer(buf)
    w.writerow(['timestamp', 'chargerId', 'faultType', 'severity', 'downtimeHours', 'rootCause', 'resolution'])
    for f in faults(): w.writerow([f['timestamp'], f['chargerId'], f['faultType'], f['severity'], f['downtime'], f['rootCause'], f['resolution']])
    return Response(buf.getvalue(), mimetype='text/csv', headers={'Content-Disposition': 'attachment; filename=faults.csv'})
@app.route('/api/cost', methods=['GET', 'POST'])
def api_cost():
    set_cost(request.get_json(silent=True) or request.args); return jsonify(cost())
@app.get('/api/predictive')
def api_predictive(): return jsonify(health())
@app.get('/api/alerts')
def api_alerts(): return jsonify(alerts())
@app.get('/api/performance')
def api_perf(): return jsonify(perf(STATE['sessions']))
@app.get('/api/whatif')
def api_whatif():
    a = request.args; set_cost(a)
    return jsonify(whatif(float(a.get('fr', 0)) / 100, float(a.get('mr', 0)) / 100, float(a.get('pm', 0))))
@app.post('/api/upload/<kind>')
def api_upload(kind):
    f = request.files.get('file')
    if not f: return jsonify(error='No file uploaded'), 400
    text = f.read(5_000_000).decode('utf-8-sig', 'ignore')
    name = os.path.basename(f.filename or 'upload.csv')[:80]
    if kind == 'logs': STATE['faults'] = parse_logs(text)
    elif kind == 'sessions': STATE['sessions'] = parse_sessions(text)
    else: return jsonify(error='Unknown kind'), 400
    keep(kind, name, text)
    STATE['source'] = name
    return jsonify(ok=True, faults=len(STATE['faults']), sessions=len(STATE['sessions']))
@app.post('/api/sample/<name>')
def api_sample(name):
    files = {'logs': 'sample-logs.csv', 'predictive': 'sample-logs-predictive.csv', 'sessions': 'sample-sessions.csv'}
    if name not in files: return jsonify(error='Unknown sample'), 400
    kind = 'sessions' if name == 'sessions' else 'logs'
    if kind == 'sessions': STATE['sessions'] = parse_sessions(read(files[name]))
    else: STATE['faults'] = parse_logs(read(files[name]))
    keep(kind, 'sample', read(files[name]))
    STATE['source'] = 'sample'
    return jsonify(ok=True)

@app.get('/api/battery/health')
def bt_health(): return jsonify(status='ok')
@app.get('/api/battery/model/info')
def bt_info():
    m = request.args.get('model', 'gru'); return jsonify(model_type=m, val_mae=MAE.get(m), n_features=16, version='1.0.0')
@app.post('/api/battery/predict')
def bt_predict():
    d = request.get_json(silent=True) or {}; return jsonify(b_predict(b_x(d), d.get('model', 'gru')))
@app.post('/api/battery/predict/batch')
def bt_batch():
    d = request.get_json(silent=True) or {}
    return jsonify([dict(battery=b.get('id'), **b_predict(b, d.get('model', 'gru'))) for b in d.get('batteries', [])])
@app.post('/api/battery/predict/trajectory')
def bt_traj():
    d = request.get_json(silent=True) or {}; r = b_predict(b_x(d), d.get('model', 'gru')); s = r['soh_predicted']
    return jsonify(soh_now=s, rul_cycles=r['remaining_cycles'],
                   trajectory=[dict(cycles_ahead=n, soh=round(max(.5, s - .00055 * n - 4e-7 * n * n), 4)) for n in range(0, 801, 100)])

# ---------------------------------------------------------------- automobile engineering labs
def A(n, d, lo, hi):
    try: v = float(request.args.get(n, d))
    except ValueError: v = float(d)
    return max(lo, min(hi, v))

@app.get('/api/auto/charging')
def auto_charging():
    """CC-CV charging: constant power to 80% SOC, then the accepted power tapers towards 8% of peak at 100%."""
    cap, s0, pc, pv, cons, tariff = A('cap', 60, 10, 200), A('s0', 10, 0, 95), A('pc', 120, 3, 400), A('pv', 100, 20, 300), A('cons', 160, 100, 300), A('tariff', 18, 1, 60)
    s1, eff = max(s0 + 1, A('s1', 90, 5, 100)), .92
    soc, t, e, t80, pts = s0, 0, 0.0, None, []
    while soc < s1 and t < 720:
        taper = 1 if soc < 80 else max(.08, 1 - (soc - 80) / 20 * .92)
        p = min(pc, pv * taper)
        pts.append([t, round(soc, 2), round(p, 1)])
        e += p / 60; soc += p / 60 / cap * 100; t += 1
        if t80 is None and soc >= 80: t80 = t
    pts.append([t, round(min(soc, s1), 2), 0])
    grid = e / eff
    return jsonify(params=dict(cap=cap, s0=s0, cons=cons), pts=pts, minutes=t, t80=t80, battKwh=round(e, 1), grid=round(grid, 1),
                   cost=round(grid * tariff), rangeKm=round(e * 1000 / cons), avgKw=round(e / (t / 60), 1) if t else 0, peakKw=max(p[2] for p in pts))

@app.get('/api/auto/thermal')
def auto_thermal():
    """Lumped thermal model: C dT/dt = I^2 R - h (T - T_amb), with hysteresis derating at 60 C and a latched trip at 85 C."""
    I0, R, amb, dur = A('i', 200, 20, 500), A('r', 25, 2, 80), A('amb', 30, -10, 55), A('dur', 45, 5, 180)
    cool, der = int(A('cool', 1, 0, 2)), int(A('derate', 1, 0, 1))
    h, C, dt = [8, 25, 60][cool], 30000.0, 10
    T, derating, tripped, events, t_lim, t_trip, peak, pts = amb, False, False, 0, None, None, amb, []
    for k in range(int(dur * 60 / dt) + 1):
        t = k * dt / 60
        if not tripped and T >= 85: tripped, t_trip = True, round(t, 1)
        if der:
            if T >= 60 and not derating: derating, events = True, events + 1
            elif T <= 55: derating = False
        I = 0 if tripped else (I0 * .5 if derating else I0)
        pts.append([round(t, 2), round(T, 2), round(I)])
        if t_lim is None and T >= 60: t_lim = round(t, 1)
        T += (I * I * R / 1000 - h * (T - amb)) / C * dt
        peak = max(peak, T)
    return jsonify(params=dict(i=I0, amb=amb), pts=pts, peak=round(peak, 1), steady=round(amb + I0 * I0 * R / 1000 / h, 1), heatW=round(I0 * I0 * R / 1000),
                   tLimit=t_lim, tTrip=t_trip, events=events, cooling=['Passive', 'Air fan', 'Liquid'][cool])

def speed_profile(kind):
    def tile(wp, n): return [(t + i * wp[-1][0], v) for i in range(n) for t, v in wp if not (i and t == 0)]
    city = [(0, 0), (15, 50), (35, 50), (47, 0), (57, 0)]
    hwy = [(0, 0), (30, 100), (150, 100), (170, 80), (260, 110), (330, 100), (390, 0)]
    wp = tile(city, 12) if kind == 'city' else hwy if kind == 'highway' else tile(city, 5) + [(t + 285, v) for t, v in hwy[1:]]
    out, j = [], 0
    for t in range(int(wp[-1][0]) + 1):
        while j < len(wp) - 2 and wp[j + 1][0] < t: j += 1
        (t0, v0), (t1, v1) = wp[j], wp[j + 1]
        out.append((v0 + (v1 - v0) * (t - t0) / (t1 - t0) if t1 > t0 else v0) / 3.6)
    return out

@app.get('/api/auto/drive')
def auto_drive():
    """Road-load model: P = m a v + 1/2 rho Cd A v^3 + Crr m g v, drivetrain efficiency 90%, regen capped at 60 kW."""
    kind = request.args.get('cycle', 'city'); kind = kind if kind in ('city', 'highway', 'mixed') else 'city'
    m, cd, crr, batt, reg, aux = A('mass', 1800, 800, 4000), A('cd', .28, .15, .6), A('crr', .010, .005, .02), A('batt', 60, 20, 150), A('regen', 60, 0, 95) / 100, A('aux', .8, 0, 5)
    v, eta, rho, g, area = speed_profile(kind), .9, 1.2, 9.81, 2.3
    e_tr = e_reg = dist = 0.0; pts = []
    for i in range(len(v) - 1):
        vm, a = (v[i] + v[i + 1]) / 2, v[i + 1] - v[i]
        pw = m * a * vm + .5 * rho * cd * area * vm ** 3 + crr * m * g * vm
        if pw >= 0: pb = pw / eta; e_tr += pb / 3600
        else: pb = -min(-pw, 60000) * reg * eta; e_reg -= pb / 3600
        dist += vm
        if i % 2 == 0: pts.append([i, round(v[i] * 3.6, 1), round((pb + aux * 1000) / 1000, 1)])
    secs, km = len(v) - 1, dist / 1000
    aux_wh = aux * 1000 * secs / 3600
    net, gross = e_tr - e_reg + aux_wh, e_tr + aux_wh
    wh, wh0 = net / km, gross / km
    rng, rng0 = batt * .9 * 1000 / wh, batt * .9 * 1000 / wh0
    return jsonify(pts=pts, km=round(km, 2), minutes=round(secs / 60, 1), avgKmh=round(km / secs * 3600, 1), whKm=round(wh), whKmNoRegen=round(wh0),
                   rangeKm=round(rng), rangeNoRegenKm=round(rng0), regenKwh=round(e_reg / 1000, 2), regenPct=round(e_reg / e_tr * 100, 1) if e_tr else 0, cycle=kind)

if __name__ == '__main__':
    app.run(debug=True, port=int(os.environ.get('PORT', 5000)))
