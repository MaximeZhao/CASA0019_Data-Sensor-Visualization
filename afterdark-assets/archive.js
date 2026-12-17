'use strict';
    const photos = {
  "map": "afterdark-assets/map.jpeg",
  "ar-card": "afterdark-assets/ar-card.jpeg",
  "ar-hold": "afterdark-assets/ar-hold.jpeg",
  "card1": "afterdark-assets/card1.webp",
  "card2": "afterdark-assets/card2.webp",
  "card3": "afterdark-assets/card3.webp",
  "card4": "afterdark-assets/card4.webp",
  "card5": "afterdark-assets/card5.webp",
  "card6": "afterdark-assets/card6.webp",
  "card7": "afterdark-assets/card7.webp",
  "card8": "afterdark-assets/card8.webp",
  "card9": "afterdark-assets/card9.webp",
  "card10": "afterdark-assets/card10.webp"
};
    const $ = s => document.querySelector(s), all = s => Array.from(document.querySelectorAll(s));
    const icons = {screen: 'M3 4h18v13H3z M12 17v4 M8 21h8 M10 8l5 2.5L10 13z', arrow: 'M4 12h16m-6-6 6 6-6 6', menu: 'M4 6h16M4 12h16M4 18h16', wave: 'M3 10v4m4-8v12m5-15v18m5-14v10m4-8v6', zoom: 'M15.5 15.5L21 21 M18 10.5a7.5 7.5 0 1 0-15 0 7.5 7.5 0 1 0 15 0M7 10.5h7m-3.5-3.5v7', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', reset: 'M4 10a8 8 0 1 1 1 7 M4 4v6h6', play: 'M6 4l13 8-13 8z', pause: 'M8 5v14M16 5v14', close: 'M5 5l14 14M5 19L19 5', full: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6', notes: 'M5 3h14v18H5z M9 8h6m-6 4h6m-6 4h3', scan: 'M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5 M3 12h18', stop: 'M6 6h12v12H6z'};
    Object.assign(icons, {
      time:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M12 6v6l4 2',
      calendar:'M3 5h18v16H3z M3 10h18 M8 3v4m8-4v4 M8 14h2m4 0h2m-8 3h2',
      power:'M12 2v10M6 5a9 9 0 1 0 12 0',
      readout:'M3 4h18v14H3zM8 21h8M12 18v3M6 14v-2m4 2V8m4 6v-4m4 4V7'
    });
    function icon(k) {return '<i aria-hidden="true"><svg viewBox="0 0 24 24"><path d="' + icons[k] + '"/></svg></i>'}
    all('[data-icon]').forEach(e => e.outerHTML = icon(e.dataset.icon));
    const fmt = n => n.toLocaleString('en-GB'), pad = n => String(n).padStart(2, '0'), pct = (n, t) => n > 0 && 100 * n / t < .05 ? '<0.1%' : (100 * n / t).toFixed(1) + '%', month = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
    const epoch = Date.UTC(2018, 0, 1), utc = h => new Date(epoch + h * 36e5);
    const london = new Intl.DateTimeFormat('en-GB', {timeZone: 'Europe/London', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'});
    const mean = n => n.total / n.hours.length;
    let selected = 2, at = (Date.UTC(2019, 4, 30, 21) - epoch) / 36e5, metric = false, chart = 0, selectedBar = -1;
    const exampleHour = at, begin = archive[0][0], end = archive[archive.length - 1][0];
    const nodes = markers.map(([marker, x, z], i) => ({marker, x, z, id: i + 1, total: 0, hours: [], rows: new Map(), byHour: Array(24).fill(0), byMonth: Array(12).fill(0), mix: species.map(() => 0), nights: {}}));
    // Use the London civil hour for visitor charts and UTC for absolute playback.
    const tz = new Intl.DateTimeFormat('en-GB', {timeZone: 'Europe/London', hour: '2-digit', hourCycle: 'h23'});
    const offsetCache = new Map();
    for (const [h, id, ...pairs] of archive) {
      const n = nodes[id - 1], t = utc(h);
      if (!offsetCache.has(h)) offsetCache.set(h, (Number(tz.format(t)) - t.getUTCHours() + 24) % 24);
      const local = utc(h + offsetCache.get(h)), night = utc(h + offsetCache.get(h) - 12).toISOString().slice(0, 10);
      let total = 0, mix = [];
      for (let j = 0; j < pairs.length; j += 2) {
        const s = pairs[j], v = pairs[j + 1]; total += v; n.mix[s] += v; mix.push([s, v]);
      }
      n.hours.push(h); n.total += total; n.rows.set(h, {total, mix: mix.sort((a, b) => b[1] - a[1])});
      n.byHour[local.getUTCHours()] += total; n.byMonth[local.getUTCMonth()] += total;
      n.nights[night] = (n.nights[night] || 0) + total;
    }
    const current = () => nodes[selected - 1], topMix = n => n.mix.map((v, i) => [i, v]).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
    function dateLabel(h, year = true) {const d = utc(h + (offsetCache.get(h) || 0)); return month[d.getUTCMonth()] + ' ' + (year ? d.getUTCFullYear() : String(d.getUTCFullYear()).slice(2))}
    function coverage(n, y) {return dateLabel(n.hours[0], y) + ' – ' + dateLabel(n.hours.at(-1), y)}
    const modal = $('#modal');
    function show(title, content, photo = false) {
      stopClock(); $('#original-file').hidden = true; modal.classList.toggle('photo', photo); $('#modalTitle').textContent = title;
      $('#modalBody').innerHTML = content; $('#modalBody').querySelectorAll('a').forEach(a => {a.target = '_blank'; a.rel = 'noopener'});
      modal.setAttribute('aria-labelledby', 'modalTitle'); modal.showModal(); modal.scrollTop = 0;
    }
    $('#close').onclick = () => modal.close();
    modal.onclick = e => {if (e.target !== modal) return; const r = modal.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) modal.close()};
    all('[data-open]').forEach(b => b.onclick = () => {
      const k = b.dataset.open; show(({audit: 'From source records to hours', engineering: 'How the system connects', encoding: 'Reading the activity index'})[k], $('#' + k).innerHTML);
      if (k === 'audit') $('#auditTable').innerHTML = '<table><tr><th>Site</th><th>Source</th><th>Hours with records</th><th>Detections</th></tr>' + nodes.map(n => '<tr><td>' + n.id + '</td><td>' + n.marker + '</td><td>' + fmt(n.hours.length) + '</td><td>' + fmt(n.total) + '</td></tr>').join('') + '</table>'
    });
    all('[data-zoom]').forEach(b => b.onclick = () => {
      const src = b.querySelector('img');
      show(b.dataset.title || 'Project detail', '<img>', true);
      const pic = $('#modalBody img');
      pic.src = src.currentSrc || src.src;
      pic.alt = src.alt;
      $('#original-file').href = pic.src;
      $('#original-file').hidden = false;
    });

    function tabs(id, labels, cb) {
      const el = $(id); el.innerHTML = labels.map(l => '<button>' + l + '</button>').join('');
      const change = i => {Array.from(el.children).forEach((b, j) => b.setAttribute('aria-pressed', i === j)); cb(i)};
      Array.from(el.children).forEach((b, i) => b.onclick = () => change(i)); change(0); return change
    }

    // Keep the original illustration when available and a labelled diagram for offline reading.
    if (navigator.onLine) {
      const remote = new Image();
      remote.referrerPolicy = 'no-referrer';
      remote.onload = () => {
        $('#echolocation').src = remote.src;
        $('#echolocation').alt = 'Illustration of a bat locating prey through echolocation';
        const credit = document.createElement('a');
        credit.href = remote.src;
        credit.textContent = 'Shutterstock';
        credit.target = '_blank';
        credit.rel = 'noopener';
        $('#echo-credit').replaceChildren('Echolocation illustration · ', credit);
      };
      remote.src = 'https://www.shutterstock.com/image-illustration/echolocation-bat-hunt-their-prey-600nw-2438894809.jpg';
    }
    const steps = [
      ['Explore the map', 'Drag to turn the park. Tap a bat to open its Night and Year charts.', 'map', 'After Dark on mobile · tap Use camera to scan a card.'],
      ['Scan a card', 'Choose Use camera and point the phone at the photo on a sensor card.', 'ar-card', 'After Dark AR · the camera recognises a card and opens Node 10.'],
      ['Keep the model', 'Move the card away or tap Hold. Turn the model, then choose Scan next to try another site.', 'ar-hold', 'After Dark AR · Hold keeps the model on screen.']
    ];
    const arView = tabs('#steps', steps.map(([title, body], i) => '<b>0' + (i + 1) + '</b><span><strong>' + title + '</strong>' + body + '</span>'), i => {
      $('#screen').src = photos[steps[i][2]]; $('#screen').alt = steps[i][3]; $('#screenCaption').textContent = steps[i][3]
    });
    $('#showCard').onclick = () => {
      const n = current();
      show('Site ' + selected + ' · Marker ' + n.marker + ' · Scan with After Dark', '<div class="targetCard"><img alt="Scan target for site ' + selected + '"></div>', true);
      $('#modalBody img').src = photos['card' + selected]
    };
    function table() {
      const max = Math.max(...nodes.map(n => metric ? mean(n) : n.total));
      $('#nodeTable').innerHTML = '<div class="tableRow"><span>Site</span><span>Marker</span><span>First to last record</span><span></span><span>' + (metric ? 'Mean / h' : 'Total') + '</span></div>' + nodes.map(n => {
        const v = metric ? mean(n) : n.total;
        return '<button class="tableRow" aria-pressed="' + (n.id === selected) + '" title="Select site ' + n.id + '"><b>' + n.id + '</b><span>' + n.marker + '</span><span>' + coverage(n, false) + '</span><i><b style="width:' + v / max * 100 + '%"></b></i><span>' + (metric ? v.toFixed(1) : fmt(v)) + '</span></button>'
      }).join('');
      $('#switchMetric').textContent = metric ? 'Show totals' : 'Show per hour';
      $('#tableNote').textContent = (metric ? 'Only hours with detections count towards the mean.' : 'Recording periods vary by site.') + ' Select a row to update the map and charts below.';
      all('button.tableRow').forEach((b, i) => b.onclick = () => choose(i + 1))
    }
    $('#switchMetric').onclick = () => {metric = !metric; table()};
    const indexOfCount = c => Math.min(100, Math.round(100 * Math.log1p(c) / Math.log(138)));
    let loop = 0;
    function stopClock() {clearInterval(loop); loop = 0; $('#play').innerHTML = icon('play') + ' Play hours'}
    function renderReplay() {
      const n = current(), r = n.rows.get(at), d = utc(at), h = d.getUTCHours(), idx = r ? indexOfCount(r.total) : 0;
      $('#toPatterns').textContent = 'Site ' + selected + ' patterns →';
      [$('#example'), $('#compare'), $('#gap')].forEach((b, i) => b.setAttribute('aria-pressed', at === exampleHour + (i === 2 ? 1 : 0) && selected === (i === 1 ? 3 : 2)));
      $('#marker').textContent = 'Marker ' + n.marker + (selected === 2 ? ' · City Mill River' : ''); $('#day').value = d.toISOString().slice(0, 10); $('#hour').value = h; $('#scrub').value = h;
      const finish = utc(at + 1);
      const changes = tz.format(d) === tz.format(finish);
      $('#local').textContent = london.format(d) + (changes ? ' BST' : '') + ' – ' + london.format(finish).slice(-5) + (changes ? ' GMT' : '') + ' · London';
      $('#count').textContent = r ? fmt(r.total) : '—'; $('#countUnit').textContent = r ? 'detections this hour' : 'no record for this hour';
      $('#gauge').textContent = 'Activity index  ' + (r ? idx : '—'); $('#needle').style.transform = 'rotate(' + 1.8 * idx + 'deg)'; $('#needle').style.opacity = r ? 1 : 0;
      $('#arc').setAttribute('stroke-dasharray', idx + ' 100');
      $('#hourMix').innerHTML = r ? r.mix.slice(0, 2).map(([s, v]) => '<div><span>' + species[s][0] + '</span><b>' + fmt(v) + '</b></div>').join('') + (r.mix.length > 2 ? '<div>Other predictions <b>' + fmt(r.total - r.mix[0][1] - r.mix[1][1]) + '</b></div>' : '') : 'No data for this site and hour. Try the next record.';
      $('#prevHour').disabled = at <= begin; $('#nextHour').disabled = at >= end; $('#play').disabled = at >= end;
      $('#jump').innerHTML = (at >= n.hours.at(-1) ? 'First record' : 'Next record') + ' ' + icon('arrow');
      all('.pin').forEach((pin, i) => {
        const row = nodes[i].rows.get(at), level = row ? indexOfCount(row.total) : 0;
        pin.style.setProperty('--glow', (level * .23 + 2) + 'px'); pin.style.setProperty('--light', 'hsl(210 100% ' + (18 + .34 * level) + '%)');
        pin.classList.toggle('on', !!row); pin.setAttribute('aria-pressed', i + 1 === selected);
        pin.title = 'Site ' + (i + 1) + ' · ' + (row ? fmt(row.total) + ' detections' : 'No record'); pin.setAttribute('aria-label', pin.title)
      })
    }
    function seek(h, manual = true) {if (manual) stopClock(); at = Math.max(begin, Math.min(end, h)); if (at === end) stopClock(); renderReplay()}
    function choose(id) {
      stopClock(); selected = id; selectedBar = -1; all('.nodeSelect').forEach(s => s.value = id);
      $('#showCard').innerHTML = icon('scan') + ' Show card ' + id;
      if (!$('#nodeTable').childElementCount) table();
      else all('button.tableRow').forEach((b, i) => b.setAttribute('aria-pressed', String(i + 1 === id)));
      renderReplay(); drawChart()
    }
    function resetExample() {at = exampleHour; choose(2); chartView(0); resetRotation()}
    all('.nodeSelect').forEach(s => {s.innerHTML = nodes.map(n => '<option value="' + n.id + '">Site ' + n.id + '</option>').join(''); s.onchange = () => {choose(+s.value);}});
    $('#hour').innerHTML = Array.from({length: 24}, (_, i) => '<option value="' + i + '">' + pad(i) + ':00</option>').join('');
    $('#day').onchange = e => {if (Number.isFinite(e.target.valueAsNumber)) seek((e.target.valueAsNumber - epoch) / 36e5 + Number($('#hour').value)); else renderReplay()};
    $('#hour').onchange = $('#scrub').oninput = e => seek(at - utc(at).getUTCHours() + Number(e.target.value));
    $('#prevHour').onclick = () => seek(at - 1); $('#nextHour').onclick = () => seek(at + 1);
    $('#jump').onclick = () => seek(current().hours.find(h => h > at) ?? current().hours[0]);
    $('#example').onclick = resetExample;
    $('#compare').onclick = () => {at = exampleHour; choose(3)};
    $('#gap').onclick = () => {at = exampleHour + 1; choose(2)};
    $('#play').onclick = () => {if (loop) {stopClock(); return } $('#play').innerHTML = icon('pause') + ' Pause'; loop = setInterval(() => seek(at + 1, false), 1600)};
    $('#hourlyArchive').addEventListener('toggle', e => {if (!e.currentTarget.open) stopClock()});
    new IntersectionObserver(entries => {if (!entries[0].isIntersecting) stopClock()}).observe($('#hourlyArchive .sim'));
    document.addEventListener('visibilitychange', () => {if (document.hidden) stopClock()});
    function drawChart() {
      const n = current(), mix = topMix(n), night = Object.entries(n.nights).sort((a, b) => b[1] - a[1])[0];
      $('#period').textContent = coverage(n, true); $('#summaryTitle').textContent = 'Site ' + n.id; $('#summarySource').textContent = 'Marker ' + n.marker;
      $('#total').innerHTML = '<strong>' + fmt(n.total) + '</strong>detections in ' + fmt(n.hours.length) + ' recorded hours';
      $('#facts').innerHTML = ['<span>Mean per recorded hour</span> &nbsp; <b>' + mean(n).toFixed(1) + '</b>', '<span>Top prediction</span><br><b>' + species[mix[0][0]][0] + ' · ' + pct(mix[0][1], n.total) + '</b>', '<span>Busiest night · noon to noon</span><br><b>' + new Date(night[0]).toLocaleDateString('en-GB', {timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric'}) + ' · ' + fmt(night[1]) + '</b>'].map(t => '<div>' + t + '</div>').join('');
      const times = Array.from({length: 24}, (_, i) => (i + 12) % 24);
      const data = chart === 0 ? times.map(h => n.byHour[h]) : chart === 1 ? n.byMonth : mix.map(m => m[1]);
      const labels = chart === 0 ? times.map(h => pad(h) + ':00–' + pad((h + 1) % 24) + ':00') : chart === 1 ? month : mix.map(([s]) => species[s][0]);
      const max = Math.max(...data), peak = data.indexOf(max);
      const total2 = n.byHour[21] + n.byHour[22];
      $('#insight').textContent = chart === 0 ? (selected === 2 ? pct(total2, n.total) + ' of detections fell between 21:00 and 23:00.' : labels[peak] + ' accounted for ' + pct(max, n.total) + ' of detections.') : chart === 1 ? month[peak] + ' accounts for ' + pct(max, n.total) + ' of this site’s detections.' : mix.length + ' species labels appear in the records for Site ' + n.id + '.';
      const plot = $('#plot'); plot.classList.toggle('species', chart === 2);
      function describe(i) {return labels[i] + (chart === 2 ? ' (' + species[mix[i][0]][2] + ')' : '') + '  ·  ' + fmt(data[i]) + ' detections  ·  ' + pct(data[i], n.total)}
      plot.innerHTML = data.map((v, i) => {
        const h = v / max * 100, lab = chart === 0 ? (i % 3 === 0 ? pad(times[i]) : '') : month[i];
        return '<button aria-label="' + describe(i) + '" title="' + describe(i) + '" class="' + ((i === peak || chart === 0 && n.id === 2 && i === 10) ? 'high' : '') + '">' + (chart === 2 ? labels[i] + '<i class="column" style="width:' + h + '%"></i><em>' + pct(v, n.total) + '</em>' : '<i class="column" style="height:' + h + '%;' + (v ? '' : 'opacity:0') + '"></i><span>' + lab + '</span>' + (i === peak ? '<b style="bottom:101%">' + fmt(max) + '</b>' : '')) + '</button>'
      }).join('');
      function showBar(i) {selectedBar = i; $('#detail').textContent = describe(i); Array.from(plot.children).forEach((b, j) => b.setAttribute('aria-pressed', i === j))}
      Array.from(plot.children).forEach((b, i) => {b.onclick = () => showBar(i); b.onfocus = () => showBar(i)});
      showBar(selectedBar < 0 ? peak : selectedBar);
      $('#plotNote').textContent = ['London time, noon to noon. Bars sum detections across all dates. Select a bar for its count.', 'London calendar months across all years. Partial months and monitoring gaps affect the totals.', 'Each detection takes its most likely label. Similar calls can be misclassified.'][chart];
    }
    const chartView = tabs('#chartTabs', ['Hour', 'Month', 'Species'], i => {chart = i; selectedBar = -1; drawChart()});

    // Orthographic projection of the team's park_ar.glb geometry, in metres.
    const view = $('#viewport'), canvas = $('#model'), pen = canvas.getContext('2d');
    let turn = -1.02, drag = null, queued = false, baseLayer = null, facets = null, sceneReady = false;
    function prepare() {
      const chunks = geometry.map(b => new Int16Array(Uint8Array.from(atob(b), c => c.charCodeAt(0)).buffer));
      baseLayer = document.createElement('canvas'); baseLayer.width = 1950; baseLayer.height = 2600;
      const c = baseLayer.getContext('2d'); c.setTransform(.13, 0, 0, .13, 975, 1300); c.fillStyle = '#1c3955'; c.fillRect(-7500, -10000, 15000, 20000);
      const colors = ['#2895bb', '#265461', '#455e79'];
      for (let k = 0; k < 3; k++) {
        const p = chunks[k]; c.fillStyle = c.strokeStyle = colors[k]; c.lineWidth = 4;
        for (let j = 0; j < p.length; j += 6) {
          c.beginPath(); c.moveTo(p[j], p[j + 1]); c.lineTo(p[j + 2], p[j + 3]); c.lineTo(p[j + 4], p[j + 5]); c.closePath(); c.fill(); c.stroke()
        }
      }
      facets = [];
      for (let k = 3; k < 5; k++) {
        const p = chunks[k];
        for (let j = 0; j < p.length; j += 9) {
          const x = p[j] / 10, y = p[j + 1] / 10, z = p[j + 2] / 10, a = p[j + 3] / 10, b = p[j + 4] / 10, d = p[j + 5] / 10, e = p[j + 6] / 10, f = p[j + 7] / 10, g = p[j + 8] / 10;
          if (Math.abs((x + a + e) / 3) > 750 || Math.abs((z + d + g) / 3) > 1000) continue;
          const shade = k === 4 ? '#a5c1db' : Math.abs(a - x) + Math.abs(e - x) > Math.abs(d - z) + Math.abs(g - z) ? '#55769a' : '#7394b6';
          facets.push({x, y, z, a, b, d, e, f, g, mx: (x + a + e) / 3, mz: (z + d + g) / 3, my: (y + b + f) / 3, shade, depth: 0})
        }
      }
    }
    nodes.forEach(n => {
      const pin = document.createElement('button'); pin.className = 'pin'; pin.textContent = n.id;
      pin.onclick = () => choose(n.id); $('#pins').append(pin); n.pin = pin
    });
    function redraw() {
      if (queued || !sceneReady) return; queued = true;
      requestAnimationFrame(() => {queued = false; try {paint()} catch {view.textContent = "Model unavailable. Choose a site from the list to explore the archive."} })
    }
    function paint() {
      const w = view.clientWidth, h = view.clientHeight; if (!w || !h) return; if (!baseLayer) prepare(); $('#modelWait')?.remove();
      const dpi = Math.min(2, Math.max(1.4, devicePixelRatio)); canvas.width = w * dpi; canvas.height = h * dpi; pen.setTransform(dpi, 0, 0, dpi, 0, 0);
      const cos = Math.cos(turn), sin = Math.sin(turn), tilt = .63, rise = .78;
      const corners = [[-750, -1000], [750, -1000], [750, 1000], [-750, 1000]];
      const fw = 1500 * Math.abs(cos) + 2000 * Math.abs(sin), fh = tilt * (1500 * Math.abs(sin) + 2000 * Math.abs(cos));
      const scale = Math.min((w - 18) / fw, (h - 50) / fh) * 1.09;
      const cx = w / 2, cy = h * .526;
      const px = (x, z) => cx + (x * cos + z * sin) * scale;
      const py = (x, z, y = 0) => cy + ((z * cos - x * sin) * tilt - y * rise) * scale;
      pen.beginPath(); corners.forEach(([x, z]) => pen.lineTo(px(x, z), py(x, z) + 7)); pen.closePath(); pen.fillStyle = '#47688b'; pen.shadowBlur = 24; pen.shadowColor = '#031227'; pen.fill(); pen.shadowBlur = 0;
      pen.save(); pen.transform(cos * scale, -sin * tilt * scale, sin * scale, cos * tilt * scale, cx, cy);
      pen.drawImage(baseLayer, -750, -1000, 1500, 2000); pen.strokeStyle = '#7b99b4'; pen.lineWidth = 3; pen.strokeRect(-750, -1000, 1500, 2000); pen.restore();
      for (const m of facets) m.depth = (m.mz * cos - m.mx * sin) * rise + m.my * tilt;
      facets.sort((a, b) => a.depth - b.depth);
      pen.lineWidth = .4;
      for (const m of facets) {
        const ax = px(m.x, m.z), ay = py(m.x, m.z, m.y), bx = px(m.a, m.d), by = py(m.a, m.d, m.b), dx = px(m.e, m.g), dy = py(m.e, m.g, m.f);
        if (Math.abs((ax - bx) * (dy - by) - (ay - by) * (dx - bx)) < .17) continue;
        pen.fillStyle = pen.strokeStyle = m.shade; pen.beginPath(); pen.moveTo(ax, ay); pen.lineTo(bx, by); pen.lineTo(dx, dy); pen.closePath(); pen.fill(); pen.stroke()
      }
      const diameter = Math.max(26, Math.min(36, w * .048)); view.style.setProperty('--pin', diameter + 'px');
      const points = nodes.map(n => ({n, x: px(n.x, n.z), y: py(n.x, n.z), u: px(n.x, n.z), v: py(n.x, n.z) - diameter * .94}));
      // Keep numbers readable at oblique viewing angles. Leader lines remain anchored at the original coordinates.
      for (let pass = 0; pass < 28; pass++) {
        points.forEach((p, i) => {
          for (const q of points.slice(i + 1)) {
            const x = p.u - q.u, y = p.v - q.v, dist = Math.hypot(x, y) || 1, shift = Math.max(0, diameter + 8 - dist) * .51 / dist;
            p.u += x * shift; p.v += y * shift; q.u -= x * shift; q.v -= y * shift
          }
          p.u = Math.min(w - diameter * .7, Math.max(diameter * .7, p.u)); p.v = Math.min(h - 48, Math.max(63, p.v))
        })
      }
      points.forEach(({n, x, y, u, v}) => {
        pen.strokeStyle = '#d9f6fe'; pen.lineWidth = 1.4; pen.beginPath(); pen.moveTo(x, y); pen.lineTo(u, v); pen.stroke();
        pen.beginPath(); pen.arc(x, y, 3, 0, 2 * Math.PI); pen.fillStyle = 'white'; pen.fill();
        n.pin.style.left = u + 'px'; n.pin.style.top = v + 'px'
      });
    }
    function resetRotation() {turn = (view.clientWidth || innerWidth) < 500 ? -.36 : -1.02; redraw()}
    view.onpointerdown = e => {if (e.target.closest('button,a') || !e.isPrimary) return; drag = {x: e.clientX, t: turn}; view.setPointerCapture(e.pointerId)};
    view.onpointermove = e => {if (drag && e.isPrimary) {turn = drag.t + (e.clientX - drag.x) * .009; redraw()} };
    view.onpointerup = view.onpointercancel = view.onlostpointercapture = () => drag = null;
    $('#rotateL').onclick = () => {turn -= .35; redraw()}; $('#rotateR').onclick = () => {turn += .35; redraw()}; $('#rotateReset').onclick = resetRotation;
    new ResizeObserver(redraw).observe(view);
    new IntersectionObserver(entries => {if (entries[0].isIntersecting && !sceneReady) {sceneReady = true; resetRotation()} }, {rootMargin: '500px'}).observe(view);
    choose(2);

(() => {
  const el = id => document.getElementById(id), months = {};
  for (const n of nodes) for (const [h, r] of n.rows) {
    let k = utc(h).toISOString().slice(0, 7), a = months[k] ??= Array(10).fill(null)
    a[n.id - 1] = (a[n.id - 1] ?? 0) + r.total
  }
  const keys = Object.keys(months).sort(), sum = a => a.reduce((x, y) => x + (y ?? 0), 0), peak = Math.max(...keys.map(k => sum(months[k])))
  function cell(box, label, css) {
    let b = document.createElement('button'); b.title = label; b.setAttribute('aria-label', label); b.style.cssText = css
    const readCell = () => { if (el('tip').textContent !== label) el('tip').textContent = label };
    b.onfocus = b.onclick = b.onpointermove = readCell;
    box.append(b)
  }
  keys.forEach(k => cell(el('bars'), k + ' · ' + fmt(sum(months[k])) + ' detections', 'height:' + 100 * sum(months[k]) / peak + '%'))
  el('years').innerHTML = '<span>Feb 2018</span><span>Linear · 0 to ' + fmt(peak) + '</span><span>May 2023</span>'
  el('tip').textContent = 'Select a cell or use the arrow keys to read a site’s monthly count.'
  const axis = el('matrixYears');
  axis.innerHTML = '<span></span>' + [11,12,12,12,12,5].map((n,i)=>'<span style="grid-column:span '+n+'">'+(2018+i)+'</span>').join('') + '<span></span>';
  let covered = 0
  nodes.forEach(({id}) => {
    let row = document.createElement('div'), c = 0; row.innerHTML = '<span>' + id + '</span>'
    for (let k of keys) {
      let v = months[k][id - 1]; if (v != null) c++
      cell(row, 'Site ' + id + ' · ' + k + ' · ' + (v == null ? 'No record' : fmt(v) + ' detections'), v == null ? 'background:#e8ecf1' : 'background:#3568b0')
    }
    covered += c; row.insertAdjacentHTML('beforeend', '<span class="coverageTotal" style="--coverage:' + 100 * c / 64 + '%"><i></i><b>' + c + ' / 64</b></span>'); el('matrix').append(row)
  })
  el('cov').textContent = covered + ' of 640 site-month combinations contain recorded data.'
})();
