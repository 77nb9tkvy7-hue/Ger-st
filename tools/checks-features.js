// Prüfungen für die neuen Funktionen (Plan docs/plan-neue-funktionen.md).
// Wird von tools/demo-check.js eingebunden: Object.assign(CHECKS, require('./checks-features')(helpers)).
// Jede Prüfung gibt eine Liste von Problemen zurück (leer = PASS).
module.exports = ({ switchRole, shot }) => {
  const ev = (page, fn, arg) => page.evaluate(fn, arg);
  const errs = (errors, p) => { if (errors.length) p.push(`${errors.length} Seitenfehler: ${errors.slice(0, 3).join(' | ')}`); return p; };

  return {
    // Task 1: Defekt-Bestand (Logik + Zusammenführen)
    defekt: async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'lager');
      const r = await ev(page, () => {
        const id = 'anker';
        const inv0 = state.inventory[id] ?? 0, def0 = (state.defect || {})[id] ?? 0;
        const pu = { id: 999, status: 'Abgeholt', items: [{ id, qty: 10, defekt: 3 }] };
        bookPickupIntoStock(pu);
        const a = { inv: (state.inventory[id] ?? 0) - inv0, def: (state.defect[id] ?? 0) - def0 };
        repairDefect(id, 2);
        const b = { inv: (state.inventory[id] ?? 0) - inv0, def: (state.defect[id] ?? 0) - def0 };
        scrapDefect(id, 1);
        const c = { inv: (state.inventory[id] ?? 0) - inv0, def: (state.defect[id] ?? 0) - def0 };
        const base = { defect: { anker: 1 } }, l = { defect: { anker: 3 } }, rem = { defect: { anker: 3 } };
        const m = merge3(base, l, rem).value.defect.anker;
        return { a, b, c, m };
      });
      if (r.a.inv !== 7 || r.a.def !== 3) p.push(`Abholung 10/3 defekt: Bestand +${r.a.inv}, Defekt +${r.a.def} (erwartet +7/+3)`);
      if (r.b.inv !== 9 || r.b.def !== 1) p.push(`Repariert 2: Bestand +${r.b.inv}, Defekt +${r.b.def} (erwartet +9/+1)`);
      if (r.c.inv !== 9 || r.c.def !== 0) p.push(`Verschrottet 1: Bestand +${r.c.inv}, Defekt +${r.c.def} (erwartet +9/0)`);
      if (r.m !== 5) p.push(`merge3 Defekt zwei Geräte je +2: ${r.m} (erwartet 5)`);
      // Oberfläche: Inventur zeigt Defekt-Zeile mit Knöpfen
      await ev(page, () => { state.lagerTab = 'inventur'; state.defect = { ...(state.defect || {}), anker: 2 }; render(); });
      const ui = await ev(page, () => { const t = document.body.innerText; return { def: /Defekt: 2/.test(t), rep: !!document.querySelector('[data-action="defect-repair"]'), scr: !!document.querySelector('[data-action="defect-scrap"]') }; });
      if (!ui.def || !ui.rep || !ui.scr) p.push(`Inventur: Defekt-Anzeige/Knöpfe fehlen ${JSON.stringify(ui)}`);
      await shot(page, 'defekt', 'lager', 390, false);
      return errs(errors, p);
    },
    // Task 1: Mindestbestand
    stock: async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'lager');
      const r = await ev(page, () => {
        state.inventory.anker = 4; state.minStock = { ...(state.minStock || {}), anker: 10 };
        const s1 = stockStatus('anker'); state.inventory.anker = 12; const s2 = stockStatus('anker');
        state.inventory.anker = -1; const s3 = stockStatus('anker'); state.inventory.anker = 4;
        const base = { minStock: { anker: 5 } }, l = { minStock: { anker: 10 } }, rem = { minStock: { anker: 5 } };
        const m = merge3(base, l, rem).value.minStock.anker;
        state.lagerTab = 'bestellungen'; render();
        const chip = [...document.querySelectorAll('.stat-chip-btn')].some(b => /Knapp/.test(b.textContent));
        state.lagerTab = 'inventur'; render();
        const row = /Knapp/.test(document.body.innerText) && /Min/.test(document.body.innerText);
        return { s1, s2, s3, m, chip, row, minBtn: !!document.querySelector('[data-action="min-open"]') };
      });
      if (r.s1 !== 'knapp' || r.s2 !== 'ok' || r.s3 !== 'fehlt') p.push(`stockStatus: ${r.s1}/${r.s2}/${r.s3} (erwartet knapp/ok/fehlt)`);
      if (r.m !== 10) p.push(`merge3 minStock: ${r.m} (erwartet 10)`);
      if (!r.chip) p.push('Lager-Leiste ohne Chip „Knapp“');
      if (!r.row || !r.minBtn) p.push('Inventur ohne Knapp-Hinweis/Min-Knopf');
      return errs(errors, p);
    },
    // Task 2: Materialliste je BV
    material: async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'chef');
      const r = await ev(page, () => {
        const pid = 990;
        state.projects.push({ id: pid, name: 'Testbau', adresse: 'X', aktiv: true });
        state.orders.push({ id: 9901, projekt: pid, person: 'Max', status: 'Geliefert', items: [{ id: 'anker', name: 'Anker', unit: 'Stk', qty: 20 }], time: '01.11.2026, 08:00' });
        state.orders.push({ id: 9902, projekt: pid, person: 'Max', status: 'Unterwegs', items: [{ id: 'anker', name: 'Anker', unit: 'Stk', qty: 5 }], time: '02.11.2026, 08:00' });
        state.pickups.push({ id: 9903, projekt: pid, status: 'Im Lager', items: [{ id: 'anker', qty: 15, defekt: 2 }] });
        const b = materialBalance(pid).find(x => x.id === 'anker');
        state.chefTab = 'bauvorhaben'; state.chefProjekt = pid; render();
        return { b, sec: !!document.getElementById('sec-material'), print: !!document.querySelector('[data-action="material-print"]') };
      });
      const b = r.b || {};
      if (b.geliefert !== 20 || b.zurueck !== 15 || b.defekt !== 2 || b.vorOrt !== 5) p.push(`materialBalance: ${JSON.stringify(b)} (erwartet 20/15/2/5)`);
      if (!r.sec || !r.print) p.push('BV-Detail ohne Abschnitt Material / Drucken');
      await shot(page, 'material', 'chef', 390, false);
      return errs(errors, p);
    },
    // Task 2: Pause-Knopf
    pause: async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'fahrer');
      const btn = await page.$('[data-action="set-driver-status"][data-status="pause"]');
      if (!btn) { p.push('kein Pause-Knopf'); return errs(errors, p); }
      await btn.click(); await page.waitForTimeout(300);
      const r = await ev(page, async () => {
        const s1 = state.driverStatus[state.name].status;
        // simulierter Zonenwechsel (weg vom Lager) darf Pause nicht überschreiben
        state.lager = state.lager || { coords: { lat: 48.1, lon: 11.5 } };
        geoName = state.name; geoZone = 'in';
        await autoDriverStatus({ lat: state.lager.coords.lat + 0.05, lon: state.lager.coords.lon, acc: 20 });
        return { s1, s2: state.driverStatus[state.name].status };
      });
      if (r.s1 !== 'pause' || r.s2 !== 'pause') p.push(`Pause: ${r.s1} → nach Zonenwechsel ${r.s2} (erwartet pause/pause)`);
      await switchRole(page, 'chef');
      const lkw = await ev(page, () => { state.chefTab = 'lkws'; render(); return /Pause/.test(document.body.innerText); });
      if (!lkw) p.push('Chef sieht Pause nicht');
      return errs(errors, p);
    },
    // Task 2: Export
    export: async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'chef');
      const r = await ev(page, () => {
        const csv = exportCSV('all');
        const lines = csv.replace(/^﻿/, '').trim().split('\n');
        const pos = state.orders.reduce((a, o) => a + (o.items || []).length, 0);
        const btn = !!document.querySelector('[data-action="export-open"]');
        return { bom: csv.charCodeAt(0) === 0xFEFF, head: lines[0], n: lines.length - 1, pos, btn };
      });
      if (!r.bom) p.push('CSV ohne BOM');
      if (r.head !== 'Nr;Datum;Bauvorhaben;Besteller;Status;Teil;Menge;Einheit;kg') p.push('Kopfzeile: ' + r.head);
      if (r.n !== r.pos) p.push(`Zeilen ${r.n} ≠ Positionen ${r.pos}`);
      if (!r.btn) p.push('kein Export-Knopf in der Chef-Übersicht');
      return errs(errors, p);
    },
    // Task 3: Anmeldung ohne Namensliste
    login: async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'baustelle');
      await ev(page, () => { document.querySelector('[data-action="logout"]').click(); });
      await page.waitForSelector('#loginPw');
      const sel = await page.$('select#loginName');
      if (sel) p.push('Anmeldeseite hat noch eine Namensliste (select)');
      const pageNames = await ev(page, () => /Jochen|Ludwig|Kemal|Chefin/.test(document.getElementById('app').innerHTML));
      if (pageNames) p.push('Mitarbeiternamen auf der Anmeldeseite sichtbar');
      // falscher Name
      await page.fill('#loginName', 'Mox'); await page.fill('#loginPw', '1234');
      await page.click('[data-action="login"]'); await page.waitForTimeout(500);
      const w1 = await ev(page, () => (document.querySelector('.warn') || {}).textContent || '');
      if (!/Name oder Passwort falsch/.test(w1)) p.push('falscher Name → Meldung: ' + w1);
      // richtiger Name, andere Schreibweise
      await page.fill('#loginName', '  max '); await page.fill('#loginPw', '1234');
      await page.click('[data-action="login"]'); await page.waitForTimeout(900);
      const who = await ev(page, () => ({ name: state.name, logged: state.loggedIn }));
      if (who.name !== 'Max' || !who.logged) p.push('Anmeldung „  max “ fehlgeschlagen: ' + JSON.stringify(who));
      // nach Abmelden vorausgefüllt
      await ev(page, () => { document.querySelector('[data-action="logout"]').click(); });
      await page.waitForSelector('#loginPw');
      const pre = await page.inputValue('#loginName');
      if (pre !== 'Max') p.push('Name nach Abmelden nicht vorausgefüllt: ' + pre);
      await shot(page, 'login', 'abgemeldet', 390, false);
      return errs(errors, p);
    },
    // Task 3: Kalender nur nach Anmeldung
    'calendar-lock': async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'baustelle');
      await ev(page, () => { document.querySelector('[data-action="logout"]').click(); });
      await page.waitForSelector('#loginPw');
      for (const view of ['calendar', 'lkwkalender']) {
        const r = await ev(page, v => { state.view = v; render(); const t = document.body.innerText; return { lock: /nur nach der Anmeldung/.test(t), btn: !!document.querySelector('[data-action="go-app"]'), leak: /BV 1\d\d|Leopold|Schulhaus|Giesing/.test(document.getElementById('app').innerHTML), authed: state.authed }; }, view);
        if (!r.lock || !r.btn) p.push(`${view}: kein Hinweis/Anmelde-Knopf ${JSON.stringify(r)}`);
        if (r.leak) p.push(`${view}: Termine/Adressen ohne Anmeldung sichtbar`);
      }
      const rpcInfo = await ev(page, async () => { const { data } = await supabaseClient.rpc('public_info'); return JSON.stringify(data || {}); });
      if (rpcInfo !== '{}') p.push('public_info liefert noch Daten: ' + rpcInfo.slice(0, 80));
      return errs(errors, p);
    },
    // Task 4: Schriften und Bausteine selbst mitgeliefert
    vendor: async ({ page, errors }) => {
      const p = [];
      const ext = [];
      page.on('request', r => { const u = r.url(); if (/fonts\.googleapis|fonts\.gstatic|cdnjs\.cloudflare|cdn\.jsdelivr|unpkg\.com/i.test(u)) ext.push(u); });
      await page.reload(); await page.waitForSelector('main');
      for (const role of ['baustelle', 'lager', 'fahrer', 'chef']) await switchRole(page, role);
      await ev(page, () => { state.chefTab = 'lkws'; render(); });
      await page.waitForTimeout(1500);
      const r = await ev(page, async () => { await document.fonts.ready; return { inter: document.fonts.check('600 16px Inter'), sg: document.fonts.check('700 16px "Space Grotesk"'), leaflet: typeof L !== 'undefined' && !!L.map }; });
      if (ext.length) p.push(`${ext.length} Anfrage(n) an fremde Server: ${ext.slice(0, 2).join(', ')}`);
      if (!r.inter || !r.sg) p.push('Schriften nicht geladen: ' + JSON.stringify(r));
      if (!r.leaflet) p.push('Kartenbaustein (Leaflet) nicht geladen');
      return errs(errors, p);
    },
    // Task 5: Beweis-Fotos
    fotos: async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'chef');
      // Testbild als Datei erzeugen (im Browser) und über die echte Datei-Eingabe wählen
      const pid = await ev(page, () => { const pr = state.projects.find(x => x.aktiv); state.chefTab = 'bauvorhaben'; state.chefProjekt = pr.id; render(); return pr.id; });
      const n0 = await ev(page, () => state.fotos.length);
      await page.click('[data-action="foto-open"]');
      const inp = await page.$('input[type=file][data-anlass="uebergabe"]');
      if (!inp) { p.push('keine Foto-Auswahl mit Anlass „Übergabe“'); return errs(errors, p); }
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR42mP8z8DwnwEIGBkYGBgYAAAeAQH/5o7nAAAAAElFTkSuQmCC', 'base64');
      await inp.setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: png });
      await page.waitForFunction(n0 => state.fotos && state.fotos.length > n0, n0, { timeout: 8000 }).catch(() => {});
      const a = await ev(page, n0 => { const f = state.fotos.length > n0 ? state.fotos[state.fotos.length - 1] : null; return f ? { f, thumb: !!document.querySelector('.foto-thumb') } : null; }, n0);
      if (!a) p.push('(a) Foto nicht gespeichert');
      else {
        if (a.f.anlass !== 'uebergabe' || a.f.by !== 'Chefin' || a.f.projekt !== pid || !a.f.ts || !a.f.path) p.push('(a) Foto-Eintrag unvollständig: ' + JSON.stringify(a.f));
        if (!a.thumb) p.push('(a) kein Vorschaubild im BV');
      }
      // (b) großes Bild wird verkleinert
      const b = await ev(page, async pid => {
        const c = document.createElement('canvas'); c.width = 4000; c.height = 3000; const g = c.getContext('2d');
        for (let i = 0; i < 400; i++) { g.fillStyle = `hsl(${i * 7},70%,50%)`; g.fillRect((i * 97) % 4000, (i * 53) % 3000, 300, 200); }
        const blob = await new Promise(r => c.toBlob(r, 'image/png'));
        const f = await takePhotoFromFile(new File([blob], 'gross.png', { type: 'image/png' }), pid, 'schaden');
        return f ? { w: f.w, h: f.h, size: f.size } : null;
      }, pid);
      if (!b || Math.max(b.w, b.h) > 1600 || b.size >= 1024 * 1024) p.push('(b) großes Bild nicht verkleinert: ' + JSON.stringify(b));
      // (c) Löschen nur 5 Min. durch den Fotografen, danach nur Ausblenden durch den Chef
      const c = await ev(page, async () => {
        const fresh = state.fotos[state.fotos.length - 1];
        const can1 = canDeleteFoto(fresh);
        const del = await deleteFoto(fresh.id);
        const old = state.fotos[state.fotos.length - 1];
        await demoAgeFoto(old.path, 6 * 60 * 1000); old.ts = new Date(Date.now() - 6 * 60 * 1000).toISOString();
        const can2 = canDeleteFoto(old);
        const srv = await supabaseClient.storage.from('fotos').remove([old.path]);
        const byId = () => state.fotos.find(f => f.id === old.id);
        await toggleHideFoto(old.id); const hid = !!byId().hidden && byId().hidden.by === 'Chefin';
        await toggleHideFoto(old.id); const unhid = !byId().hidden;
        return { can1, del, gone: !state.fotos.some(f => f.id === fresh.id), can2, srvErr: !!srv.error, hid, unhid, oldId: old.id };
      });
      if (!c.can1 || !c.del || !c.gone) p.push('(c) frisches Foto nicht löschbar: ' + JSON.stringify(c));
      if (c.can2 || !c.srvErr) p.push('(c) Foto nach 6 Min. noch löschbar: ' + JSON.stringify(c));
      if (!c.hid || !c.unhid) p.push('(c) Ausblenden/Einblenden durch Chef geht nicht');
      await switchRole(page, 'baustelle');
      const noHide = await ev(page, id => { state.fotoView = id; render(); const r = !document.querySelector('[data-action="foto-hide"]'); state.fotoView = null; render(); return r; }, c.oldId);
      if (!noHide) p.push('(c) Baustelle sieht Ausblenden-Knopf');
      // (d) Upload-Fehler
      const d = await ev(page, async pid => {
        const n0 = state.fotos.length; const orig = supabaseClient.storage.from;
        supabaseClient.storage.from = () => ({ upload: async () => ({ data: null, error: { message: 'kein Netz' } }) });
        const c = document.createElement('canvas'); c.width = 20; c.height = 20; const blob = await new Promise(r => c.toBlob(r, 'image/png'));
        const f = await takePhotoFromFile(new File([blob], 'x.png', { type: 'image/png' }), pid, 'vorher');
        supabaseClient.storage.from = orig;
        return { f, same: state.fotos.length === n0, toast: (document.getElementById('toast') || {}).textContent || '' };
      }, pid);
      if (d.f || !d.same || !/nicht gespeichert/.test(d.toast)) p.push('(d) Upload-Fehler falsch behandelt: ' + JSON.stringify(d));
      await shot(page, 'fotos', 'chef', 390, false);
      return errs(errors, p);
    },
    // Task 6: Mängel melden
    maengel: async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'baustelle');
      const btn = await page.$('[data-action="mangel-open"]');
      if (!btn) { p.push('kein Knopf „Mangel melden“ bei der Baustelle'); return errs(errors, p); }
      await btn.click();
      await page.fill('#mangelText', 'Belag lose');
      await page.click('[data-action="mangel-send"]'); await page.waitForTimeout(600);
      const a = await ev(page, () => { const m = (state.maengel || []).filter(x => x.status === 'offen'); return { n: m.length, last: m[m.length - 1] }; });
      if (a.n < 1 || !a.last || a.last.text !== 'Belag lose' || a.last.by !== 'Max') p.push('Mangel nicht gespeichert: ' + JSON.stringify(a));
      await switchRole(page, 'chef');
      const b = await ev(page, () => { state.chefTab = 'uebersicht'; render(); const sec = document.getElementById('sec-maengel'); return { sec: !!sec, done: document.querySelectorAll('[data-action="mangel-done"]').length, chip: [...document.querySelectorAll('.stat-chip-btn')].some(x => /Mängel/.test(x.textContent)) }; });
      if (!b.sec || b.done < 1) p.push('Chef sieht offenen Mangel nicht: ' + JSON.stringify(b));
      if (!b.chip) p.push('Chef-Leiste ohne Chip „Mängel“');
      const n0 = a.n;
      await page.click('[data-action="mangel-done"]'); await page.waitForTimeout(400);
      const c = await ev(page, () => (state.maengel || []).filter(x => x.status === 'offen').length);
      if (c !== n0 - 1) p.push(`nach Erledigt noch ${c} offen (erwartet ${n0 - 1})`);
      await shot(page, 'maengel', 'chef', 390, false);
      return errs(errors, p);
    },
    // Task 6: Unterschrift
    signatur: async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'fahrer');
      const oid = await ev(page, () => { const o = state.orders.find(x => x.status === 'Unterwegs'); state.fahrerTab = 'lieferungen'; render(); return o && o.id; });
      const btn = await page.$(`[data-action="sig-open"][data-order="${oid}"]`);
      if (!btn) { p.push('kein Knopf „Unterschrift“ auf der Karte „Unterwegs“'); return errs(errors, p); }
      await btn.click(); await page.waitForSelector('#sigCanvas');
      await page.waitForFunction(() => !document.getAnimations().length, null, { timeout: 3000 }).catch(() => {});  // Einblenden (280 ms) abwarten, sonst stimmen die Koordinaten nicht
      const box = await (await page.$('#sigCanvas')).boundingBox();
      await page.mouse.move(box.x + 30, box.y + 60); await page.mouse.down();
      for (let i = 1; i <= 12; i++) await page.mouse.move(box.x + 30 + i * 20, box.y + 60 + (i % 2 ? 50 : 0));
      await page.mouse.up();
      await page.waitForTimeout(5000);  // Neuzeichnen/Polling abwarten
      const b = await ev(page, () => { const c = document.getElementById('sigCanvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let ink = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0 && d[i - 1] < 128) ink++; return { strokes: (state.sigDraft || {}).strokes ? state.sigDraft.strokes.length : 0, ink }; });
      if (b.strokes < 1 || b.ink < 20) p.push('(b) Striche nach 5 s weg: ' + JSON.stringify(b));
      await page.fill('#sigName', 'Herr Huber');
      await page.click('[data-action="sig-save"]'); await page.waitForTimeout(800);
      const a = await ev(page, async id => { const o = state.orders.find(x => x.id === id); await printOrderWithSig(id); return { sig: o.signatur || null, img: !!document.querySelector('#printArea img.ls-sig'), name: /Herr Huber/.test(document.getElementById('printArea').innerHTML) }; }, oid);
      if (!a.sig || !a.sig.path || a.sig.name !== 'Herr Huber') p.push('(a) Unterschrift nicht gespeichert: ' + JSON.stringify(a.sig));
      if (!a.img || !a.name) p.push('(a) Lieferschein ohne Unterschrift-Bild/Name');
      return errs(errors, p);
    },
    // Task 7: geschützte Zeilen (Zeit/Unterweisung) – Server-Regeln im Demo-Client nachgebaut
    schutz: async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'baustelle');
      const a = await ev(page, async () => {
        const own = await appendProtected('zeit:2026-11', { id: 't1', person: 'Max', projekt: 101, in: '2026-11-08T07:00:00Z' });
        const foreign = await appendProtected('zeit:2026-11', { id: 't2', person: 'Jochen', projekt: 101, in: '2026-11-08T07:00:00Z' });
        const korr = await appendProtected('zeit:2026-11', { id: 't1', person: 'Max', projekt: 101, in: '2026-11-08T07:00:00Z', korr: { in: 'x' } });
        const rows = await loadProtected('zeit:');
        return { own, foreign, korr, persons: rows.flatMap(r => r.entries.map(e => e.person)), team: ciTeam() };
      });
      if (!a.own) p.push('eigener Eintrag nicht gespeichert');
      if (a.foreign) p.push('Baustelle konnte fremden Eintrag schreiben');
      if (a.korr) p.push('Baustelle konnte Korrektur setzen');
      if (a.persons.some(n => !a.team.includes(n))) p.push('Baustelle liest fremde Einträge: ' + a.persons.join(','));
      await switchRole(page, 'chef');
      const b = await ev(page, async () => {
        const w = await appendProtected('zeit:2026-11', { id: 't3', person: 'Ludwig', projekt: 101, in: '2026-11-08T06:00:00Z' });
        const rows = await loadProtected('zeit:');
        return { w, persons: [...new Set(rows.flatMap(r => r.entries.map(e => e.person)))].sort() };
      });
      if (!b.w) p.push('Chef kann nicht schreiben');
      if (!b.persons.includes('Max') || !b.persons.includes('Ludwig')) p.push('Chef liest nicht alle: ' + b.persons.join(','));
      const leak = await ev(page, () => JSON.stringify(stateToValue()).includes('"zeit:'));
      if (leak) p.push('Zeit-Daten im großen Datensatz');
      return errs(errors, p);
    },
    // Task 8: Einchecken, Stunden, Regiebericht
    zeit: async ({ page, context, errors }) => {
      const p = [];
      await context.grantPermissions(['geolocation']);
      await switchRole(page, 'baustelle');
      const bv = await ev(page, () => { const x = state.projects.find(q => q.aktiv && q.coords); return { id: x.id, lat: x.coords.lat, lon: x.coords.lon }; });
      const tryIn = async (dLat, acc) => {
        await context.setGeolocation({ latitude: bv.lat + dLat, longitude: bv.lon, accuracy: acc });
        await page.click('[data-action="ci-in"]');
        const hint = await page.$('[data-action="ci-hint-ok"]');
        if (hint) { await hint.click(); }
        await page.waitForTimeout(900);
        return ev(page, () => ({ msg: state.ciMsg || '', open: (state.zeit || []).filter(e => e.person === 'Max' && !e.out).length, hintSeen: true }));
      };
      const far = await tryIn(0.0036, 20);
      if (!/zu weit/i.test(far.msg) || far.open) p.push('(a) 400 m: ' + JSON.stringify(far));
      const bad = await tryIn(0.00072, 250);
      if (!/ungenau/i.test(bad.msg) || bad.open) p.push('(a) ±250 m: ' + JSON.stringify(bad));
      const ok = await tryIn(0.00072, 20);
      if (ok.open !== 1) p.push('(a) 80 m nicht eingecheckt: ' + JSON.stringify(ok));
      await page.click('[data-action="ci-out"]'); await page.waitForTimeout(700);
      const out1 = await ev(page, () => (state.zeit || []).filter(e => e.person === 'Max' && !e.out).length);
      if (out1 !== 0) p.push('(a) Auschecken ging nicht');
      // (b) Kolonne: Chef legt Team an, Max checkt 3 Personen ein und aus
      await switchRole(page, 'chef');
      const kset = await ev(page, () => setKolonne('Max', ['Kemal', 'Jochen']));
      if (!kset) p.push('(b) Kolonne nicht gespeichert');
      await switchRole(page, 'baustelle');
      await page.waitForTimeout(400);
      await page.click('[data-action="ci-in"]'); await page.waitForTimeout(900);
      const team = await ev(page, () => (state.zeit || []).filter(e => !e.out).map(e => e.person).sort().join(','));
      if (team !== 'Jochen,Kemal,Max') p.push('(b) Kolonne eingecheckt: ' + team);
      await page.click('[data-action="ci-out"]'); await page.waitForTimeout(900);
      const team2 = await ev(page, () => (state.zeit || []).filter(e => !e.out).length);
      if (team2 !== 0) p.push('(b) Kolonne nicht ausgecheckt: ' + team2);
      // (c) Stunden + Korrektur, Kalender-Spalte nur Chef
      const h = await ev(page, () => hoursOf({ in: '2026-11-08T06:00:00Z', out: '2026-11-08T14:30:00Z' }));
      if (h !== 8.5) p.push('(c) hoursOf 06:00–14:30 = ' + h);
      await switchRole(page, 'chef');
      const c = await ev(page, async pid => {
        await appendProtected('zeit:2026-11', { id: 'k1', person: 'Max', projekt: pid, in: '2026-11-03T06:00:00Z', out: '2026-11-03T14:30:00Z', by: 'Max' });
        await loadZeit();
        const e = state.zeit.find(x => x.id === 'k1');
        await korrigiereZeit(e, { in: '2026-11-03T06:30:00Z', out: '2026-11-03T14:30:00Z', grund: 'Pause' });
        await loadZeit();
        state.view = 'calendar'; state.dpWeek = weekStartISO('2026-11-03'); render();   // Dispo zeigt eine Woche
        const el = [...document.querySelectorAll('.cal-hours')].map(x => x.textContent).join(' | ');
        return { h: hoursOf(state.zeit.find(x => x.id === 'k1')), el };
      }, bv.id);
      if (c.h !== 8) p.push('(c) korrigiert ≠ 8,0: ' + c.h);
      if (!/8,0/.test(c.el) || !/korrigiert/.test(c.el)) p.push('(c) Kalender zeigt Stunden nicht: ' + c.el.slice(0, 120));
      const g = await ev(page, () => { const w = document.querySelector('.ci-grid'); if (w) w.scrollIntoView(); return w ? { rows: w.querySelectorAll('tbody tr').length, txt: w.textContent } : null; });
      if (!g || !g.rows || !/Max/.test(g.txt) || !/–/.test(g.txt)) p.push('(c) Stempeluhr-Tabelle fehlt: ' + JSON.stringify(g));
      await shot(page, 'zeit', 'chef-kalender', 390, false);
      const rb = await ev(page, pid => { state.view = 'app'; state.chefTab = 'bauvorhaben'; state.chefProjekt = pid; render(); const h = document.getElementById('sec-regie'); return !!h && /8,0/.test(h.parentElement.textContent); }, bv.id);
      if (!rb) p.push('(c) Regiebericht im BV fehlt/ohne Stunden');
      await switchRole(page, 'baustelle');
      const d = await ev(page, () => { state.view = 'calendar'; render(); const r = { cls: document.querySelectorAll('.cal-hours').length, txt: /Stunden/.test(document.getElementById('app').innerText) }; state.view = 'app'; render(); return r; });
      if (d.cls || d.txt) p.push('(d) Nicht-Chef sieht Stunden im Kalender');
      return errs(errors, p);
    },
    // Task 9: Prüfprotokoll + QR-Freigabe
    pruefung: async ({ page, context, errors }) => {
      const p = [];
      await switchRole(page, 'baustelle');
      const btn = await page.$('[data-action="pruef-open"]');
      if (!btn) { p.push('kein Knopf für das Prüfprotokoll bei der Baustelle'); return errs(errors, p); }
      await btn.click();
      const pid = await ev(page, () => state.pruefDraft.projekt);
      const n0 = await ev(page, pid => (state.projects.find(x => x.id === pid).pruefungen || []).length, pid);
      const ks = await ev(page, () => [...document.querySelectorAll('[data-action="pp-toggle"]')].map(b => b.dataset.k));
      for (const k of ks) await page.click('[data-action="pp-toggle"][data-k="' + k + '"]');
      await page.click('[data-action="pruef-save"][data-erg="frei"]'); await page.waitForTimeout(300);
      const noFoto = await ev(page, pid => ({ warn: (state.pruefDraft || {}).warn || '', n: (state.projects.find(x => x.id === pid).pruefungen || []).length }), pid);
      if (!/Foto/.test(noFoto.warn) || noFoto.n !== n0) p.push('ohne Foto nicht gesperrt: ' + JSON.stringify(noFoto));
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR42mP8z8DwnwEIGBkYGBgYAAAeAQH/5o7nAAAAAElFTkSuQmCC', 'base64');
      await (await page.$('input[type=file][data-pruef="1"]')).setInputFiles({ name: 'g.png', mimeType: 'image/png', buffer: png });
      await page.waitForFunction(() => state.pruefDraft && state.pruefDraft.fotoIds.length > 0, null, { timeout: 8000 }).catch(() => {});
      await page.click('[data-action="pruef-save"][data-erg="frei"]'); await page.waitForTimeout(600);
      const r = await ev(page, async pid => {
        const pr = state.projects.find(x => x.id === pid), last = (pr.pruefungen || []).slice(-1)[0];
        printAushang(pid);
        const img = document.querySelector('#printArea img.qr');
        return { erg: last && last.ergebnis, fotos: last && last.fotoIds.length, token: pr.freigabeToken, qr: !!img && /^data:image/.test(img.src) };
      }, pid);
      if (r.erg !== 'frei' || !r.fotos || !r.token) p.push('Protokoll nicht gespeichert: ' + JSON.stringify(r));
      if (!r.qr) p.push('Aushang ohne QR-Bild');
      await page.waitForFunction(t => (localStorage.getItem('demo-state') || '').includes(t), r.token, { timeout: 8000 }).catch(() => {});  // gespeichert, bevor die öffentliche Seite liest
      const pub = await context.newPage();
      await pub.goto('file://' + require('path').resolve(__dirname, '..', 'freigabe.html') + '?t=' + r.token + '&demo=1');
      await pub.waitForFunction(() => document.getElementById('status').textContent !== '…', null, { timeout: 8000 }).catch(() => {});
      const txt = await pub.evaluate(() => document.body.innerText);
      if (!/freigegeben/i.test(txt) || !new RegExp('BV ' + pid).test(txt)) p.push('Freigabe-Seite zeigt Status nicht: ' + txt.slice(0, 100));
      if (/Max|Jochen|Ludwig|Chefin/.test(txt)) p.push('Freigabe-Seite zeigt Namen');
      await shot(page, 'pruefung', 'baustelle', 390, false);
      return errs(errors, p);
    },
    // Task 9: Unterweisungen
    unterweisung: async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'chef');
      const id = await ev(page, () => createUnterweisung('Leitergang sichern', 'Immer Luke schließen.'));
      if (!id) { p.push('Unterweisung nicht angelegt'); return errs(errors, p); }
      await switchRole(page, 'fahrer');
      const card = await page.$('.uw-card [data-action="uw-ok"]');
      if (!card) { p.push('Fahrer sieht keine Unterweisung'); return errs(errors, p); }
      for (let n = 0; n < 5 && await page.$('.uw-card [data-action="uw-ok"]'); n++) { await page.click('.uw-card [data-action="uw-ok"]'); await page.waitForTimeout(500); }
      const gone = await ev(page, id => !document.querySelector('.uw-card') && ((state.uwBest || {})[id] || []).some(e => e.person === 'Ludwig'), id);
      if (!gone) p.push('Karte nach Bestätigen noch sichtbar');
      await switchRole(page, 'chef');
      const r = await ev(page, () => { state.chefTab = 'personal'; render(); const el = document.getElementById('sec-uw'); return el ? el.parentElement.textContent : ''; });
      if (!/1 \/ \d/.test(r) || !/Ludwig/.test(r)) p.push('Chef sieht Bestätigung nicht: ' + r.slice(0, 160));
      return errs(errors, p);
    },
    // Task 10: Reihenfolge vorschlagen (OSRM ist im Test gesperrt -> Rückfall nächster Nachbar)
    reihenfolge: async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'fahrer');
      const r = await ev(page, async () => {
        const out = await orderStops({ lat: 48.0, lon: 11.0 }, [{ id: 'c', lat: 48.03, lon: 11.0 }, { id: 'a', lat: 48.01, lon: 11.0 }, { id: 'b', lat: 48.02, lon: 11.0 }]);
        return out.map(x => x.id).join('');
      });
      if (r !== 'abc') p.push('Reihenfolge (Rückfall): ' + r + ' (erwartet abc)');
      // Oberfläche: zwei Bestellungen in der Tour -> Knopf -> Nummern + Google-Maps-Link
      const ui = await ev(page, async () => {
        const ids = state.orders.filter(o => (o.status === 'Bereit zur Abholung' || o.status === 'Beladen') && o.projekt).map(o => o.id).slice(0, 2);
        state.tourSel = ids; state.fahrerTab = 'lieferungen'; render();
        const b = document.querySelector('[data-action="tour-order"]'); if (!b) return { btn: false };
        b.click(); await new Promise(r => setTimeout(r, 1500));
        return { btn: true, order: (state.tourOrder || []).length, badges: document.querySelectorAll('.stop-badge').length, maps: !!document.querySelector('a.tour-maps[href*="google.com/maps/dir"]') };
      });
      if (!ui.btn || ui.order < 2 || ui.badges < 2 || !ui.maps) p.push('Tour-Reihenfolge in der Oberfläche: ' + JSON.stringify(ui));
      await shot(page, 'reihenfolge', 'fahrer', 390, false);
      return errs(errors, p);
    },
    // Task 10: Fahrtenliste
    fahrten: async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'chef');
      const r = await ev(page, async () => {
        const pr = state.projects.find(x => x.aktiv && x.coords);
        const now = new Date(), ts = now.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
        state.orders.push({ id: 9801, projekt: pr.id, person: 'Max', status: 'Geliefert', fahrer: 'Ludwig', items: [{ id: 'anker', name: 'Anker', unit: 'Stk', qty: 2 }], time: ts, steps: { Geliefert: now.toISOString() } });
        state.orders.push({ id: 9802, projekt: pr.id, person: 'Max', status: 'Geliefert', fahrer: 'Kemal', items: [{ id: 'anker', name: 'Anker', unit: 'Stk', qty: 2 }], time: ts, steps: { Geliefert: now.toISOString() } });
        const rows = await fahrtenData('month');
        const mine = rows.filter(x => x.id === 9801 || x.id === 9802);
        const btn = !!document.querySelector('[data-action="fahrten-open"]');
        return { n: mine.length, km: mine.map(x => x.km), fahrer: mine.map(x => x.fahrer).sort().join(','), btn, csv: fahrtenCSV(rows).split('\n')[0] };
      });
      if (r.n !== 2 || !r.km.every(k => k > 0)) p.push('Fahrtenliste: ' + JSON.stringify(r));
      if (r.fahrer !== 'Kemal,Ludwig') p.push('Fahrer fehlen: ' + r.fahrer);
      if (!r.btn) p.push('kein Knopf „Fahrtenliste“ beim Chef');
      if (!/^﻿?Datum;Fahrer;Bestellung;Bauvorhaben;km/.test(r.csv)) p.push('CSV-Kopf: ' + r.csv);
      return errs(errors, p);
    },
    // Gesamtprüfung: Funde I2, I3, I4, I5, I7, I9
    'review-fixes': async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'baustelle');
      // I2: Ladefehler darf vorhandene Zeiten/Bestätigungen nicht löschen
      const i2 = await ev(page, async () => {
        await loadZeit(); await loadUwBest();
        const z0 = state.zeit.length, u0 = JSON.stringify(state.uwBest);
        const orig = supabaseClient.rpc;
        supabaseClient.rpc = async (fn, a) => (fn === 'prot_read' ? { data: null, error: { message: 'kein Netz' } } : orig(fn, a));
        await loadZeit(); await loadUwBest();
        supabaseClient.rpc = orig;
        return { z0, z1: state.zeit.length, same: JSON.stringify(state.uwBest) === u0 };
      });
      if (!i2.z0 || i2.z1 !== i2.z0 || !i2.same) p.push('I2 Ladefehler löscht Daten: ' + JSON.stringify(i2));
      // I3: Abfragen alle 4 s nur aktueller + Vormonat (nicht die ganze Historie)
      const i3 = await ev(page, async () => {
        const seen = []; const orig = supabaseClient.rpc;
        supabaseClient.rpc = async (fn, a) => { if (fn === 'prot_read') seen.push(a.p_prefix); return orig(fn, a); };
        await loadShared();
        supabaseClient.rpc = orig;
        return seen;
      });
      if (i3.includes('zeit:') || !i3.some(x => /^zeit:\d{4}-\d{2}$/.test(x))) p.push('I3 Abfrage-Präfixe: ' + i3.join(','));
      // I4: zwei Geräte legen je ein Prüfprotokoll an -> beide bleiben
      const i4 = await ev(page, () => {
        const base = { projects: [{ id: 101, pruefungen: [{ id: 1, ergebnis: 'frei' }] }] };
        const l = { projects: [{ id: 101, pruefungen: [{ id: 1, ergebnis: 'frei' }, { id: 2, ergebnis: 'gesperrt' }] }] };
        const r = { projects: [{ id: 101, pruefungen: [{ id: 1, ergebnis: 'frei' }, { id: 3, ergebnis: 'frei' }] }] };
        return merge3(base, l, r).value.projects[0].pruefungen.map(x => x.id).sort().join(',');
      });
      if (i4 !== '1,2,3') p.push('I4 Prüfprotokolle zusammengeführt: ' + i4);
      // I5: Foto-Nummern kollidieren nicht zwischen Geräten (keine Umnummerierung)
      const i5 = await ev(page, async () => {
        const c = document.createElement('canvas'); c.width = 10; c.height = 10; const blob = await new Promise(r => c.toBlob(r, 'image/png'));
        const f = await takePhotoFromFile(new File([blob], 'x.png', { type: 'image/png' }), 101, 'vorher');
        const m = merge3({ fotos: [] }, { fotos: [{ id: 'fa', path: 'a' }] }, { fotos: [{ id: 'fb', path: 'b' }] }).value.fotos.map(x => x.id).sort().join(',');
        return { type: typeof (f && f.id), m };
      });
      if (i5.type !== 'string' || i5.m !== 'fa,fb') p.push('I5 Foto-Ids: ' + JSON.stringify(i5));
      // I7: abgelaufene/fehlgeschlagene Foto-Links werden neu geholt
      const i7 = await ev(page, async () => {
        const f = state.fotos.find(x => x.projekt === 101);
        fotoUrlCache[f.path] = { url: 'alt', exp: Date.now() - 1000 };
        await refreshFotoUrls();
        const e = fotoUrlCache[f.path];
        return { isObj: !!e && typeof e === 'object', renewed: !!e && e.url !== 'alt' && e.exp > Date.now() };
      });
      if (!i7.isObj || !i7.renewed) p.push('I7 Foto-Links: ' + JSON.stringify(i7));
      // I9: neue Knöpfe mind. 48 px hoch
      const h = async sel => ev(page, s => Math.min(...[...document.querySelectorAll(s)].filter(e => e.offsetParent).map(e => e.getBoundingClientRect().height), 999), sel);
      const small = [];
      for (const s of ['.fotos-btns .mini-btn']) { const v = await h(s); if (v < 48) small.push(s + '=' + Math.round(v)); }
      await switchRole(page, 'chef');
      for (const s of ['.export-row .mini-btn']) { const v = await h(s); if (v < 48) small.push(s + '=' + Math.round(v)); }
      await switchRole(page, 'lager');
      await ev(page, () => { state.lagerTab = 'inventur'; render(); });
      for (const s of ['.inv-extra .mini-btn', '.inv-min-link']) { const v = await h(s); if (v < 48) small.push(s + '=' + Math.round(v)); }
      if (small.length) p.push('I9 Knöpfe unter 48 px: ' + small.join(', '));
      return errs(errors, p);
    },
    // Zurück-Pfeil auf den Kalender-Seiten: zurück zur vorigen Seite + Stelle; Handy-Zurück genauso
    'zurueck': async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'chef');
      await page.setViewportSize({ width: 390, height: 500 });
      await ev(page, () => { state.chefTab = 'uebersicht'; render(); window.scrollTo(0, 400); });
      await page.waitForTimeout(200);
      const y0 = await ev(page, () => window.scrollY);
      const go = async a => { await ev(page, () => { state.menuOpen = true; render(); }); await page.click(`[data-action="${a}"]`); await page.waitForTimeout(500); };
      await go('go-calendar');
      const a = await ev(page, () => ({ v: state.view, y: window.scrollY, btn: !!document.querySelector('.view-back') }));
      if (a.v !== 'calendar' || !a.btn || a.y > 5) p.push('Kalender ohne Zurück-Knopf/oben: ' + JSON.stringify(a));
      await page.click('[data-action="cal-switch"][data-v="lkwkalender"]'); await page.waitForTimeout(300);
      const b = await ev(page, () => ({ v: state.view, mode: dpFahrMode() }));
      if (b.v !== 'lkwkalender' || b.mode !== 'ist') p.push('Umschalter LKW falsch: ' + JSON.stringify(b));
      await page.click('.view-back'); await page.waitForTimeout(500);
      const c = await ev(page, () => ({ v: state.view, tab: state.chefTab, y: window.scrollY }));
      if (c.v !== 'app' || c.tab !== 'uebersicht' || Math.abs(c.y - y0) > 40) p.push('Zurück zur App falsch: ' + JSON.stringify({ ...c, y0 }));
      // Handy-Zurück (Browser-Verlauf)
      await go('go-calendar');
      await page.click('[data-action="cal-switch"][data-v="lkwkalender"]'); await page.waitForTimeout(300);
      await page.goBack(); await page.waitForTimeout(500);
      const d = await ev(page, () => ({ v: state.view, y: window.scrollY }));
      if (d.v !== 'app' || Math.abs(d.y - y0) > 40) p.push('Handy-Zurück falsch: ' + JSON.stringify({ ...d, y0 }));
      const h = await ev(page, () => document.querySelector('.view-back') ? 1 : 0);
      if (h) p.push('Zurück-Knopf in der App sichtbar');
      return errs(errors, p);
    },
    // Kalender: nur Chef bearbeitet (ohne Extra-Passwort); LKW-Kalender nur Chef + Fahrer; Geplant/Gefahren
    'dispo-rechte': async ({ page, errors }) => {
      const p = [];
      const look = async (role, view) => { await switchRole(page, role); return ev(page, v => { state.menuOpen = true; goView(v); render(); const r = {
        edit: document.querySelectorAll('[data-action="dp-cell"]').length, grid: !!document.querySelector('.dp-wrap'),
        lkwMenu: !!document.querySelector('[data-action="go-lkwkalender"]'), form: !!document.querySelector('#lkwDate'),
        pw: !!document.querySelector('[data-action="cal-unlock-ask"]'), mode: !!document.querySelector('[data-action="dp-mode"]') };
        state.menuOpen = false; render(); return r; }, view); };
      const c1 = await look('chef', 'calendar');
      if (!c1.edit || c1.pw) p.push('Chef kann Kalender nicht direkt bearbeiten: ' + JSON.stringify(c1));
      const c2 = await look('chef', 'lkwkalender');
      if (!c2.edit || !c2.form || !c2.mode) p.push('Chef im LKW-Kalender: ' + JSON.stringify(c2));
      const f1 = await look('fahrer', 'calendar');
      if (f1.edit || f1.pw) p.push('Fahrer kann Kalender bearbeiten: ' + JSON.stringify(f1));
      const f2 = await look('fahrer', 'lkwkalender');
      if (!f2.grid || f2.edit || f2.form || !f2.mode) p.push('Fahrer im LKW-Kalender: ' + JSON.stringify(f2));
      for (const r of ['lager', 'baustelle']) {
        const x = await look(r, 'lkwkalender');
        if (x.grid || x.lkwMenu) p.push(r + ' sieht LKW-Kalender: ' + JSON.stringify(x));
      }
      // Geplant / Gefahren
      await switchRole(page, 'chef');
      const g = await ev(page, async () => {
        state.dpWeek = null; state.dpFahrMode = 'plan'; goView('lkwkalender'); render();
        const offen = [...document.querySelectorAll('.dp-wrap tbody th')].some(th => th.textContent.includes(t('dpNoDriverRow')));
        state.lkwEntries.push({ id: state.lkwCounter++, date: todayISO(), time: '07:15', projekt: state.projects[0].id, notiz: '', fahrer: 'Ludwig' });
        state.fahrten.push({ id: state.fahrtCounter++, date: todayISO(), fahrer: 'Ludwig', kind: 'lieferung', ref: 'o999', text: 'IstFahrt', auto: true });
        render();
        const row = n => [...document.querySelectorAll('.dp-wrap tbody tr')].find(tr => tr.querySelector('th').textContent.trim() === n);
        const planTxt = (row('Ludwig') || {}).textContent || '';
        state.dpFahrMode = 'ist'; render();
        const istTxt = (row('Ludwig') || {}).textContent || '';
        const offenIst = [...document.querySelectorAll('.dp-wrap tbody th')].some(th => th.textContent.includes(t('dpNoDriverRow')));
        return { offen, plan: planTxt.includes('07:15') && !planTxt.includes('IstFahrt'), ist: istTxt.includes('IstFahrt') && !istTxt.includes('07:15'), offenIst };
      });
      if (!g.offen || !g.plan || !g.ist || g.offenIst) p.push('Geplant/Gefahren falsch: ' + JSON.stringify(g));
      return errs(errors, p);
    },
    // BV-Nummer änderbar (nur Anzeige, interne id bleibt), doppelte Nummer abgelehnt
    'bv-nummer': async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'chef');
      const a = await ev(page, async () => {
        const pr = state.projects[0], other = state.projects[1];
        state.chefTab = 'bauvorhaben'; state.chefProjekt = pr.id; render();
        const inp = document.getElementById('bvNr-' + pr.id);
        if (!inp) return { noInput: true };
        inp.value = 'BV 2026-17'; inp.dispatchEvent(new Event('change', { bubbles: true }));
        await new Promise(r => setTimeout(r, 300));
        const after = { nr: pr.nr, id: pr.id, label: projektLabel(pr.id), orders: state.orders.filter(o => o.projekt === pr.id).length };
        const inp2 = document.getElementById('bvNr-' + pr.id);
        inp2.value = String(bvNr(other)); inp2.dispatchEvent(new Event('change', { bubbles: true }));
        await new Promise(r => setTimeout(r, 300));
        return { ...after, dup: pr.nr, text: document.getElementById('app').textContent.includes('BV 2026-17') };
      });
      if (a.noInput) p.push('kein Nummern-Feld im BV-Detail');
      else {
        if (a.nr !== '2026-17' || !/BV 2026-17/.test(a.label) || !a.text) p.push('Nummer nicht übernommen: ' + JSON.stringify(a));
        if (a.dup !== '2026-17') p.push('doppelte Nummer angenommen: ' + a.dup);
        if (!a.orders) p.push('Bestellungen hängen nicht mehr am BV');
      }
      await switchRole(page, 'fahrer');
      const f = await ev(page, () => !document.querySelector('[id^="bvNr-"]'));
      if (!f) p.push('Fahrer sieht Nummern-Feld');
      return errs(errors, p);
    },
    // BV löschen: nur Chef (aktiv + Archiv), zwei Rückfragen; Abbrechen bei der 2. löscht nichts
    'bv-loeschen': async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'chef');
      const a = await ev(page, async () => {
        const pr = state.projects[0];
        state.chefTab = 'bauvorhaben'; state.chefProjekt = pr.id; render();
        const activeBtn = !!document.querySelector('[data-action="projekt-delete"]');
        pr.aktiv = false; render();
        const btn = () => document.querySelector('[data-action="projekt-delete"]');
        if (!btn()) return { noBtn: true, activeBtn };
        const n0 = state.projects.length, orders = state.orders.filter(o => o.projekt === pr.id).length;
        let asked = 0; const realConfirm = window.confirm;
        window.confirm = () => { asked++; return asked < 2; };          // 1. ja, 2. nein
        btn().click(); await new Promise(r => setTimeout(r, 300));
        const afterCancel = { n: state.projects.length, asked };
        asked = 0; window.confirm = () => { asked++; return true; };
        btn().click(); await new Promise(r => setTimeout(r, 500));
        window.confirm = realConfirm;
        return { activeBtn, n0, afterCancel, asked, n1: state.projects.length, gone: !state.projects.some(x => x.id === pr.id),
          detail: state.chefProjekt, ordersKept: state.orders.filter(o => o.projekt === pr.id).length === orders };
      });
      if (a.noBtn) p.push('kein Löschen-Knopf im Archiv-BV');
      else {
        if (!a.activeBtn) p.push('kein Löschen-Knopf bei aktivem BV');
        if (a.afterCancel.n !== a.n0 || a.afterCancel.asked !== 2) p.push('Abbrechen bei 2. Rückfrage hat trotzdem gelöscht: ' + JSON.stringify(a));
        if (a.asked !== 2 || !a.gone || a.n1 !== a.n0 - 1 || a.detail) p.push('nicht gelöscht/zweimal gefragt: ' + JSON.stringify(a));
        if (!a.ordersKept) p.push('Bestellungen verschwunden');
      }
      return errs(errors, p);
    },
    // Bestellung löschen: Chef immer, Baustelle nur eigene „Neu“, zwei Rückfragen
    'bestellung-loeschen': async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'chef');
      const c = await ev(page, async () => {
        state.chefTab = 'uebersicht'; state.showDone = {}; render();
        const btn = document.querySelector('[data-action="order-delete"]');
        if (!btn) return { noBtn: true };
        const id = +btn.dataset.order, n0 = state.orders.length;
        let asked = 0; const real = window.confirm;
        window.confirm = () => { asked++; return asked < 2; };
        btn.click(); await new Promise(r => setTimeout(r, 300));
        const cancelN = state.orders.length;
        asked = 0; window.confirm = () => { asked++; return true; };
        document.querySelector(`[data-action="order-delete"][data-order="${id}"]`).click(); await new Promise(r => setTimeout(r, 500));
        window.confirm = real;
        return { n0, cancelN, asked, n1: state.orders.length, gone: !state.orders.some(o => o.id === id) };
      });
      if (c.noBtn) p.push('Chef: kein Löschen-Knopf an Bestellungen');
      else if (c.cancelN !== c.n0 || c.asked !== 2 || !c.gone || c.n1 !== c.n0 - 1) p.push('Chef-Löschen falsch: ' + JSON.stringify(c));
      await switchRole(page, 'baustelle');
      const b = await ev(page, () => {
        const mk = (status, person) => ({ id: 9000 + Math.floor(Math.random() * 999), baustelle: 'Test', person, status, items: [], time: '' });
        const own = state.orders.filter(o => o.person === state.name);
        const neu = own.find(o => o.status === 'Neu'), alt = own.find(o => o.status !== 'Neu');
        return { neuOk: neu ? canDeleteOrder(neu) : null, altOk: alt ? canDeleteOrder(alt) : null,
          fremd: canDeleteOrder(mk('Neu', 'Jemand anders')), eigenNeu: canDeleteOrder(mk('Neu', state.name)), eigenBereit: canDeleteOrder(mk('Bereit zur Abholung', state.name)) };
      });
      if (!b.eigenNeu || b.fremd || b.eigenBereit || b.altOk === true) p.push('Baustelle-Rechte falsch: ' + JSON.stringify(b));
      await switchRole(page, 'lager');
      const l = await ev(page, () => !document.querySelector('[data-action="order-delete"]'));
      if (!l) p.push('Lager sieht Löschen-Knopf');
      return errs(errors, p);
    },
    // Lager: Bestellung groß öffnen (Antippen), Packen darin; geplante Lieferung drucken
    'lager-gross': async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'lager');
      await ev(page, () => { state.lagerTab = 'bestellungen'; render(); });
      const head = await page.$('.order-head.big-tap');
      if (!head) { p.push('Bestellkopf nicht antippbar'); return errs(errors, p); }
      await head.evaluate(el => el.click()); await page.waitForTimeout(250);
      const a = await ev(page, () => ({ open: !!document.querySelector('.order-big .order-card-big'), id: state.lagerBig,
        h: document.querySelector('.order-big') && document.querySelector('.order-big').getBoundingClientRect().height, vh: innerHeight }));
      if (!a.open || !a.id) p.push('große Ansicht nicht offen: ' + JSON.stringify(a));
      const tap = await page.$('.order-big .pick-tap');
      if (tap) {
        await tap.evaluate(el => el.click()); await page.waitForTimeout(250);
        const b = await ev(page, () => { const o = state.orders.find(x => x.id === state.lagerBig); return { still: !!document.querySelector('.order-big'), pick: o && o.pick && Object.keys(o.pick).length, st: o && o.status }; });
        if (!b.still || !b.pick) p.push('Packen in großer Ansicht klappt nicht: ' + JSON.stringify(b));
      }
      await shot(page, 'lager-gross', 'lager', 390, false);
      await page.click('[data-action="lager-big-close"]'); await page.waitForTimeout(200);
      if (await ev(page, () => !!document.querySelector('.order-big') || state.lagerBig)) p.push('schließt nicht');
      await ev(page, () => { state.lagerTab = 'geplant'; render(); });
      const pr = await ev(page, () => {
        const b = document.querySelector('[data-action="print-planned"]'); if (!b) return { noBtn: true };
        let printed = false; const real = window.print; window.print = () => { printed = true; };
        b.click(); window.print = real;
        const area = document.getElementById('printArea');
        return { printed, rows: area.querySelectorAll('.ls-items tbody tr').length, boxes: area.querySelectorAll('.ls-items tbody .ls-box').length, cols: area.querySelectorAll('.ls-items thead th').length, h1: area.querySelector('h1') && area.querySelector('h1').textContent };
      });
      if (pr.noBtn) p.push('kein Druck-Knopf an geplanter Lieferung');
      else if (!pr.printed || !pr.rows) p.push('geplante Lieferung nicht gedruckt: ' + JSON.stringify(pr));
      else if (pr.boxes !== pr.rows || pr.cols !== 3) p.push('Lieferschein: Kästchen/Spalten falsch: ' + JSON.stringify(pr));
      return errs(errors, p);
    },
    // Geplante Lieferungen: groß öffnen (alle Rollen), Drucken, Löschen nur Chef mit zwei Rückfragen
    'geplant-gross': async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'fahrer');
      await ev(page, () => { state.fahrerTab = 'geplant'; render(); });
      const f = await ev(page, async () => {
        const head = document.querySelector('[data-action="plan-big"]'); if (!head) return { noBtn: true };
        head.click(); await new Promise(r => setTimeout(r, 200));
        return { open: !!document.querySelector('.order-big .order-card-big'), del: !!document.querySelector('[data-action="delete-planned"]'), print: !!document.querySelector('.order-big [data-action="print-planned"]') };
      });
      if (f.noBtn || !f.open || !f.print) p.push('Fahrer: groß öffnen/Drucken fehlt: ' + JSON.stringify(f));
      if (f.del) p.push('Fahrer sieht Löschen');
      await shot(page, 'geplant-gross', 'fahrer', 390, false);
      await ev(page, () => { state.planBig = null; render(); });
      await switchRole(page, 'chef');
      await ev(page, () => { state.chefTab = 'planen'; render(); });
      const c = await ev(page, async () => {
        const btn = document.querySelector('[data-action="delete-planned"]'); if (!btn) return { noBtn: true };
        const id = +btn.dataset.id, n0 = state.plannedDeliveries.length;
        let asked = 0; const real = window.confirm;
        window.confirm = () => { asked++; return asked < 2; };
        btn.click(); await new Promise(r => setTimeout(r, 300));
        const cancelN = state.plannedDeliveries.length, asked1 = asked;
        asked = 0; window.confirm = () => { asked++; return true; };
        document.querySelector(`[data-action="delete-planned"][data-id="${id}"]`).click(); await new Promise(r => setTimeout(r, 500));
        window.confirm = real;
        return { n0, cancelN, asked1, asked, n1: state.plannedDeliveries.length };
      });
      if (c.noBtn) p.push('Chef: kein Löschen an geplanter Lieferung');
      else if (c.cancelN !== c.n0 || c.asked1 !== 2 || c.asked !== 2 || c.n1 !== c.n0 - 1) p.push('Chef-Löschen falsch: ' + JSON.stringify(c));
      return errs(errors, p);
    },
    // Tribüne = dritter System-Reiter (Bestellen + Inventur); neue Teile aus den Lieferscheinen
    'tribuene': async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'baustelle');
      const a = await ev(page, () => {
        const tabs = [...document.querySelectorAll('[data-action="system-tab"]')].map(b => b.dataset.sys);
        state.systemSel = 'tribuene'; state.catalogSearch = ''; render();
        const cats = document.querySelectorAll('.art').length;
        state.catalogSearch = 'frosch'; render();
        const hit = /Frosch/.test(document.getElementById('app').textContent);
        state.catalogSearch = ''; render();
        const ids = CATALOG.map(c => c.id);
        return { tabs, cats, hit, dup: ids.length - new Set(ids).size, keep: ['stielMZ_200', 'belag_300', 'rahmenSL70_200offen', 'anker', 'planen'].every(id => ids.includes(id)) };
      });
      if (a.tabs.join() !== 'modul,system,tribuene') p.push('System-Reiter: ' + a.tabs.join());
      if (!a.cats) p.push('Tribüne zeigt keine Kategorien');
      if (!a.hit) p.push('Suche findet Frosch nicht');
      if (a.dup) p.push('doppelte Artikel-IDs: ' + a.dup);
      if (!a.keep) p.push('alte Artikel-IDs fehlen');
      await ev(page, () => { state.systemSel = 'tribuene'; render(); const d = [...document.querySelectorAll('.art')].find(x => /Diagonale/.test(x.textContent)); if (d) { const b = d.querySelector('button, [data-action]'); if (b) b.click(); } const t = document.querySelector('[data-action="system-tab"][data-sys="tribuene"]'); if (t) t.scrollIntoView(); });
      await page.waitForTimeout(200);
      await shot(page, 'tribuene', 'baustelle', 390, false);
      await switchRole(page, 'lager');
      const l = await ev(page, () => { state.lagerTab = 'inventur'; state.systemSel = 'tribuene'; render(); return document.querySelectorAll('.inv-row').length; });
      if (l < 50) p.push('Inventur Tribüne: nur ' + l + ' Zeilen');
      await ev(page, () => { state.systemSel = 'modul'; render(); });
      return errs(errors, p);
    },
    // Teile-Listen (Chef, Einstellungen): umbenennen, Reihenfolge, ausblenden
    'teile-listen': async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'chef');
      await ev(page, () => { state.menuOpen = true; render(); });
      await page.click('[data-action="go-einstellungen"]'); await page.waitForTimeout(300);
      const a = await ev(page, async () => {
        const rows = document.querySelectorAll('.ps-row').length;
        const inp = document.getElementById('psName-belag');
        if (!inp) return { rows, noInput: true };
        inp.value = 'Stahlboden'; inp.dispatchEvent(new Event('change', { bubbles: true }));
        await new Promise(r => setTimeout(r, 300));
        document.querySelector('[data-action="ps-move"][data-type="belag"][data-d="top"]').click();
        await new Promise(r => setTimeout(r, 300));
        document.querySelector('[data-action="ps-hide"][data-type="anker"]').click();
        await new Promise(r => setTimeout(r, 300));
        return { rows, first: sysPartOrder('modul')[0], name: state.partNames.belag, hid: partHiddenIn('modul', 'anker') };
      });
      if (a.noInput || a.rows < 30) p.push('Teile-Liste fehlt: ' + JSON.stringify(a));
      else if (a.first !== 'belag' || a.name !== 'Stahlboden' || !a.hid) p.push('Ändern klappt nicht: ' + JSON.stringify(a));
      await ev(page, () => { const x = document.querySelector('.ps-card'); if (x) window.scrollTo(0, x.getBoundingClientRect().top + scrollY - 60); });
      await page.waitForTimeout(2500);
      await shot(page, 'teile-listen', 'chef', 390, false);
      await switchRole(page, 'baustelle');
      const b = await ev(page, () => {
        state.view = 'app'; state.systemSel = 'modul'; state.catalogSearch = ''; render();
        const arts = [...document.querySelectorAll('.art')].map(x => x.textContent.replace(/\s+/g, ' ').trim());
        const firstArt = arts.findIndex(x => /Stahlboden/.test(x));
        const anker = arts.some(x => /^Anker/.test(x));
        state.catalogSearch = 'belag stahl'; render();
        const byOrig = /Stahlboden/.test(document.getElementById('app').textContent);
        state.catalogSearch = ''; render();
        return { firstArt, anker, byOrig, nameInCatalog: CATALOG.filter(c => c.type === 'belag').map(itemName)[0] };
      });
      if (b.firstArt < 0 || b.anker || !b.byOrig || !/^Stahlboden/.test(b.nameInCatalog)) p.push('Baustelle sieht Änderung nicht: ' + JSON.stringify(b));
      const ro = await ev(page, () => { state.view = 'einstellungen'; render(); const r = !!document.querySelector('.ps-row'); state.view = 'app'; render(); return r; });
      if (ro) p.push('Baustelle sieht Teile-Listen-Editor');
      return errs(errors, p);
    },
    // Notizen im Bauvorhaben (nur Chef)
    'bv-notiz': async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'chef');
      const a = await ev(page, async () => {
        const pr = state.projects.find(x => x.aktiv);
        state.view = 'app'; state.chefTab = 'bauvorhaben'; state.chefProjekt = pr.id; render();
        const ta = document.getElementById('bvNotiz-' + pr.id);
        if (!ta) return { noField: true };
        ta.value = 'Kran erst ab 9 Uhr\nSchlüssel bei Hausmeister'; ta.dispatchEvent(new Event('change', { bubbles: true }));
        await new Promise(r => setTimeout(r, 400));
        render();
        const again = document.getElementById('bvNotiz-' + pr.id).value;
        state.chefProjekt = null; render();
        const mark = [...document.querySelectorAll('.proj-row')].some(r => r.dataset.id == pr.id && r.querySelector('[title*="Kran"]'));
        return { saved: pr.notiz, again, mark, id: pr.id };
      });
      if (a.noField) p.push('kein Notizfeld im BV');
      else if (!/Kran/.test(a.saved || '') || !/Hausmeister/.test(a.again) || !a.mark) p.push('Notiz nicht gespeichert/angezeigt: ' + JSON.stringify(a));
      await switchRole(page, 'fahrer');
      const f = await ev(page, () => { state.fahrerTab = 'bauvorhaben'; render(); return !document.querySelector('[id^="bvNotiz-"]') && !/Hausmeister/.test(document.getElementById('app').textContent); });
      if (!f) p.push('Fahrer sieht die Notiz');
      return errs(errors, p);
    },
    // Bildvergleich: Bestellliste Baustelle vs. Planen (Chef) vs. BV-Detail
    'planen-look': async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'baustelle');
      await ev(page, () => { state.systemSel = 'modul'; state.openArt = 'stielMZ'; render(); const x = document.querySelector('.art-list'); if (x) window.scrollTo(0, x.getBoundingClientRect().top + scrollY - 160); });
      await page.waitForTimeout(300); await shot(page, 'look-baustelle', 'baustelle', 390, false);
      await ev(page, () => { const x = [...document.querySelectorAll('.art')].find(a => /Spindel/.test(a.textContent)); if (x) window.scrollTo(0, x.getBoundingClientRect().top + scrollY - 160); });
      await page.waitForTimeout(300); await shot(page, 'look-baustelle2', 'baustelle', 390, false);
      await switchRole(page, 'chef');
      await ev(page, () => { state.chefTab = 'planen'; state.systemSel = 'modul'; state.openArt = 'stielMZ'; render(); window.scrollTo(0, 0); });
      await page.waitForTimeout(300); await shot(page, 'look-planen', 'chef', 390, false);
      await ev(page, () => { const x = document.querySelector('.art-list'); if (x) window.scrollTo(0, x.getBoundingClientRect().top + scrollY - 160); });
      await page.waitForTimeout(300); await shot(page, 'look-planen2', 'chef', 390, false);
      await ev(page, () => { state.chefTab = 'bauvorhaben'; state.chefProjekt = state.projects.find(x => x.aktiv).id; render(); const x = document.querySelector('.art-list'); if (x) window.scrollTo(0, x.getBoundingClientRect().top + scrollY - 200); });
      await page.waitForTimeout(300); await shot(page, 'look-bv', 'chef', 390, false);
      return errs(errors, p);
    },
    // nur Bildschirmfotos: Teile-Fenster mit Zeichnung (nicht im all-Lauf)
    'bilder-look': async ({ page, errors }) => {
      await switchRole(page, 'baustelle');
      for (const typ of ['stielMZ', 'konsole70M', 'rahmenSL70']) {
        await ev(page, t => { state.itemPopup = CATALOG.find(c => c.type === t).id; render(); }, typ);
        await page.waitForTimeout(400); await shot(page, 'pic-' + typ, 'baustelle', 390, false);
      }
      await ev(page, () => { state.itemPopup = null; state.systemSel = 'modul'; state.openArt = null; render(); const x = document.querySelector('.art-list'); if (x) window.scrollTo(0, x.getBoundingClientRect().top + scrollY - 120); });
      await page.waitForTimeout(300); await shot(page, 'pic-liste', 'baustelle', 390, false);
      await switchRole(page, 'chef');
      await ev(page, () => { const o = state.orders.find(x => x.status !== 'Geliefert'); openOrderEdit('order', o.id); });
      await page.waitForTimeout(400); await shot(page, 'oe-handy', 'chef', 390, false);
      await page.setViewportSize({ width: 1280, height: 820 }); await page.waitForTimeout(400); await shot(page, 'oe-pc', 'chef', 1280, false);
      await ev(page, () => closeOrderEdit());
      await page.setViewportSize({ width: 800, height: 1000 });
      await ev(page, () => { const o = state.orders.find(x => x.items.length > 1) || state.orders[0]; const real = window.print; window.print = () => {}; printOrder(o.id); window.print = real; });
      await page.emulateMedia({ media: 'print' }); await page.waitForTimeout(300); await shot(page, 'lieferschein', 'chef', 800, false); await page.emulateMedia({ media: 'screen' });
      return errs(errors, []);
    },
    // Vlies (umgangssprachlich „Fließ“) in allen drei Teile-Listen, Suche findet beide Schreibweisen
    'vlies': async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'baustelle');
      const r = await ev(page, () => ['modul', 'system', 'tribuene'].map(sys => {
        state.systemSel = sys; state.catalogSearch = 'fließ'; render();
        const a = /Vlies/.test(document.querySelector('.art-list').textContent);
        state.catalogSearch = ''; render();
        const b = [...document.querySelectorAll('.art')].some(x => /Vlies/.test(x.textContent));
        return sys + ':' + a + '/' + b;
      }));
      if (r.some(x => /false/.test(x))) p.push('Vlies fehlt: ' + r.join(' '));
      await ev(page, () => { state.systemSel = 'modul'; render(); });
      return errs(errors, p);
    },
    'stiel-teller': async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'baustelle');
      const r = await ev(page, () => ['stielverbinder', 'tellerverbinder', 'stiel teller'].map(q => {
        state.systemSel = 'modul'; state.catalogSearch = q; render();
        const ok = /Stiel-\/Tellerverbinder/.test(document.querySelector('.art-list').textContent);
        state.catalogSearch = ''; render(); return q + ':' + ok;
      }));
      if (r.some(x => /false/.test(x))) p.push('Stiel-/Tellerverbinder nicht gefunden: ' + r.join(' '));
      const inList = await ev(page, () => [...document.querySelectorAll('.art')].some(x => /Stiel-\/Tellerverbinder/.test(x.textContent)));
      if (!inList) p.push('Stiel-/Tellerverbinder fehlt in Modul-Liste');
      return errs(errors, p);
    },
    'spezialteile': async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'baustelle');
      // nur Freitext, ohne Katalogteil, muss bestellbar sein
      await ev(page, () => { state.cart = {}; state.sonderText = ''; render(); });
      if (!(await page.$('#sonderText'))) p.push('Baustelle: Feld Spezialteile fehlt');
      await page.fill('#sonderText', 'Sonderkonsole 1,35 m');
      const en = await ev(page, () => !document.querySelector('[data-action="open-order-review"]').disabled);
      if (!en) p.push('Knopf bleibt gesperrt trotz Spezialteil');
      const n0 = await ev(page, () => state.orders.length);
      await page.click('[data-action="open-order-review"]'); await page.waitForTimeout(200);
      const rv = await ev(page, () => /Sonderkonsole/.test(document.querySelector('.drawer').textContent));
      if (!rv) p.push('Entwurf zeigt Spezialteil nicht');
      await page.click('[data-action="submit-order-final"]'); await page.waitForTimeout(300);
      const o = await ev(page, () => { const o = state.orders[state.orders.length - 1]; return { n: state.orders.length, sonder: o.sonder, txt: state.sonderText }; });
      if (o.n !== n0 + 1 || o.sonder !== 'Sonderkonsole 1,35 m' || o.txt) p.push('Bestellung ohne Spezialteil: ' + JSON.stringify(o));
      await ev(page, () => { state.confirmOrder = null; render(); });
      const card = await ev(page, () => [...document.querySelectorAll('.order-card')].some(c => /Sonderkonsole/.test(c.textContent)));
      if (!card) p.push('Karte zeigt Spezialteil nicht');
      // Chef Planen
      await switchRole(page, 'chef');
      await ev(page, () => { state.chefTab = 'planen'; state.cart = {}; state.sonderText = ''; render(); });
      if (!(await page.$('#sonderText'))) p.push('Planen: Feld Spezialteile fehlt');
      const pdN = await ev(page, () => {
        const pr = state.projects.find(x => x.aktiv);
        state.sonderText = 'Alu-Treppe Sonder'; state.planReview = { projekt: pr.id, date: todayISO() }; render();
        return state.plannedDeliveries.length;
      });
      await page.click('[data-action="add-planned-delivery"]'); await page.waitForTimeout(300);
      const pd = await ev(page, () => state.plannedDeliveries[state.plannedDeliveries.length - 1]);
      if (await ev(page, () => state.plannedDeliveries.length) !== pdN + 1 || pd.sonder !== 'Alu-Treppe Sonder') p.push('Geplante Lieferung ohne Spezialteil');
      return errs(errors, p);
    },
    'teile-bilder': async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'baustelle');
      const r = await ev(page, () => {
        const got = id => { state.itemPopup = id; render(); const ph = document.querySelector('.item-popup-photo'); const x = { pic: !!(ph && ph.querySelector('svg.part-pic')) }; state.itemPopup = null; render(); return x.pic; };
        const typen = [...new Set(CATALOG.map(c => c.type))];
        const ohne = typen.filter(t => !PART_PICS[t]);
        return { stiel: got(CATALOG.find(c => c.type === 'stielMZ').id), rahmen: got(CATALOG.find(c => c.type === 'rahmenSL70').id), trib: got(CATALOG.find(c => c.type === 'tStiel').id), n: typen.length - ohne.length };
      });
      if (!r.stiel || !r.rahmen) p.push('Zeichnung fehlt im Teile-Fenster: ' + JSON.stringify(r));
      if (r.trib) p.push('Tribüne sollte noch „Foto folgt“ zeigen');
      if (r.n < 90) p.push('zu wenige Zeichnungen: ' + r.n);
      return errs(errors, p);
    },
    'bestellung-bearbeiten': async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'chef');
      const id = await ev(page, () => {
        let o = state.orders.find(x => x.status === 'Neu');
        if (!o) { o = { id: state.orderCounter++, baustelle: 'Test', person: 'Max', items: [{ id: CATALOG[0].id, name: CATALOG[0].name, unit: 'Stk', qty: 2 }], status: 'Neu', time: nowStr() }; state.orders.push(o); }
        state.chefTab = 'uebersicht'; render(); return o.id;
      });
      const btn = await page.$(`[data-action="oe-open"][data-kind="order"][data-id="${id}"]`);
      if (!btn) p.push('Chef: Bearbeiten-Knopf fehlt'); else { await btn.click(); await page.waitForTimeout(200); }
      if (!(await page.$('.oe-zettel')) || !(await page.$('.oe-shop .art-list'))) p.push('Bearbeiten-Fenster (Zettel + Liste) geht nicht auf');
      const newId = await ev(page, () => CATALOG.find(c => c.type === 'riegel').id);
      await page.fill('#catalogSearch', 'riegel'); await page.waitForTimeout(200);
      await ev(page, nid => { state.oeDraft.order.slice().forEach(x => oeSetQty(x, 0)); oeSetQty(nid, 7); state.oeDraft.sonder = 'Sonderteil X'; render(); }, newId);
      await page.click('[data-action="oe-save"]'); await page.waitForTimeout(300);
      const o = await ev(page, i => { const o = state.orders.find(x => x.id === i); return { items: o.items.map(x => x.id + ':' + x.qty), sonder: o.sonder, by: o.changedBy, open: !!state.oeDraft }; }, id);
      const zt = await ev(page, () => ({ cart: Object.keys(state.cart).length, main: !!document.querySelector('main .order-card') }));
      if (!zt.main) p.push('Nach dem Speichern fehlt die Übersicht');
      if (o.open || o.items.length !== 1 || o.items[0] !== newId + ':7' || o.sonder !== 'Sonderteil X' || !o.by) p.push('Speichern falsch: ' + JSON.stringify(o));
      // leer speichern geht nicht
      await ev(page, i => { openOrderEdit('order', i); state.oeDraft.order.slice().forEach(x => oeSetQty(x, 0)); state.oeDraft.sonder = ''; render(); }, id);
      await page.click('[data-action="oe-save"]'); await page.waitForTimeout(200);
      if (!(await ev(page, () => !!(state.oeDraft && state.oeDraft.warn)))) p.push('Leere Bestellung wurde gespeichert');
      await ev(page, () => { closeOrderEdit(); });
      // geplante Lieferung (Chef)
      const pdOk = await ev(page, () => { const pd = state.plannedDeliveries[0]; if (!pd) return 'none'; openOrderEdit('plan', pd.id); oeSetQty(state.oeDraft.order[0] || CATALOG[0].id, 3); return pd.id; });
      if (pdOk !== 'none') { await page.click('[data-action="oe-save"]'); await page.waitForTimeout(200);
        const ch = await ev(page, i => !!state.plannedDeliveries.find(x => x.id === i).changedBy, pdOk); if (!ch) p.push('Geplante Lieferung nicht geändert'); }
      // Rechte
      const r = await ev(page, i => { const o = state.orders.find(x => x.id === i); const was = state.role, wasName = state.name; const res = {};
        for (const [role, name] of [['lager', 'X'], ['fahrer', 'X'], ['baustelle', 'Fremd'], ['baustelle', o.person]]) { state.role = role; state.name = name; res[role + ':' + name] = canEditOrder(o); }
        state.role = was; state.name = wasName; return res; }, id);
      if (!r['lager:X'] || r['fahrer:X'] || r['baustelle:Fremd'] || !r['baustelle:Max']) p.push('Rechte falsch: ' + JSON.stringify(r));
      // nach "Bereit": weiter änderbar, Bestand wird um die Änderung nachgebucht; Geliefert nicht
      const inv = await ev(page, async () => {
        const it = CATALOG.find(c => state.inventory[c.id] > 20) || CATALOG.find(c => c.type === 'riegel');
        const o = { id: state.orderCounter++, baustelle: 'T', person: 'Max', items: [{ id: it.id, name: it.name, unit: 'Stk', qty: 5 }], status: 'Unterwegs', time: nowStr() };
        state.orders.push(o); await saveShared(); const before = state.inventory[it.id] ?? 0;
        const oo = state.orders.find(x => x.baustelle === 'T' && x.status === 'Unterwegs'); openOrderEdit('order', oo.id); oeSetQty(it.id, 8); return { id: oo.id, it: it.id, before };
      });
      await page.click('[data-action="oe-save"]'); await page.waitForTimeout(200);
      const inv2 = await ev(page, x => ({ now: state.inventory[x.it] ?? 0, geliefert: canEditOrder({ status: 'Geliefert' }) }), inv);
      if (inv2.now !== inv.before - 3) p.push('Bestand nach Änderung falsch: ' + JSON.stringify([inv, inv2]));
      if (inv2.geliefert) p.push('Geliefert darf nicht bearbeitet werden');
      return errs(errors, p);
    },
    'liste-import': async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'baustelle');
      await ev(page, () => { state.cart = {}; state.sonderText = ''; state.systemSel = 'modul'; render(); });
      if (!(await page.$('[data-action="imp-open"]'))) p.push('Baustelle: Import-Knopf fehlt');
      await page.click('[data-action="imp-open"]'); await page.waitForTimeout(150);
      await page.fill('#impText', 'Gerüst Messestand – Materialliste\nStiel mit Zapfen 2,00 m\t24\nBelag Stahl 3,00 m;30\n10 Anker\n5x Sonderkonsole Spezial\nGesamt ca. 6.330 kg, ohne Diagonale 0,30 m');
      await page.click('[data-action="imp-parse"]'); await page.waitForTimeout(150);
      const rows = await ev(page, () => state.importDraft && state.importDraft.rows && state.importDraft.rows.map(r => r.id + ':' + r.qty));
      const want = ['stielMZ_200:24', 'belag_300:30', 'anker:10', ':5'];
      if (JSON.stringify(rows) !== JSON.stringify(want)) p.push('Erkennung falsch: ' + JSON.stringify(rows));
      await shot(page, 'import-vorschau', 'baustelle', 390, false);
      await ev(page, () => { window.__conf = window.confirm; window.confirm = () => true; });
      await page.click('[data-action="imp-apply"]'); await page.waitForTimeout(200);
      const c = await ev(page, () => { window.confirm = window.__conf; return { cart: state.cart, sonder: state.sonderText, open: !!state.importDraft }; });
      if (c.open || c.cart.stielMZ_200 !== 24 || c.cart.belag_300 !== 30 || c.cart.anker !== 10 || !/5× Sonderkonsole Spezial/.test(c.sonder)) p.push('Übernehmen falsch: ' + JSON.stringify(c));
      await ev(page, () => { state.cart = {}; state.sonderText = ''; render(); });
      // Excel-Datei (wie der Materialauszug: Blatt mit Teil | Länge | Menge, Mengen 0 überspringen)
      { const XLSX = require('../vendor/xlsx/xlsx.full.min.js'); const os = require('os'), path = require('path');
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Info'], ['egal']]), 'Deckblatt');
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Teil', 'Länge', 'Stück'], ['Stiel mit Zapfen', '2,00', 12], ['Riegel', '1,50', 0], ['Anker', '', 7]]), 'Materialauszug Modul');
        const fp = path.join(os.tmpdir(), 'imp-test.xlsx'); require('fs').writeFileSync(fp, XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
        await page.click('[data-action="imp-open"]'); await page.waitForTimeout(150);
        await page.setInputFiles('#impFile', fp); await page.waitForTimeout(1500);
        const xr = await ev(page, () => state.importDraft && state.importDraft.rows && state.importDraft.rows.map(r => r.id + ':' + r.qty));
        if (JSON.stringify(xr) !== JSON.stringify(['stielMZ_200:12', 'anker:7'])) p.push('Excel-Import falsch: ' + JSON.stringify(xr) + ' ' + JSON.stringify(await ev(page, () => state.importDraft && state.importDraft.warn)));
        await ev(page, () => { state.importDraft = null; render(); }); }
      // auch beim Planen und im Bearbeiten-Fenster
      await switchRole(page, 'chef');
      await ev(page, () => { state.chefTab = 'planen'; render(); });
      if (!(await page.$('[data-action="imp-open"]'))) p.push('Planen: Import-Knopf fehlt');
      await ev(page, () => { const o = state.orders.find(x => x.status !== 'Geliefert'); openOrderEdit('order', o.id); });
      if (!(await page.$('.oe-shop [data-action="imp-open"]'))) p.push('Bearbeiten: Import-Knopf fehlt');
      await page.click('.oe-shop [data-action="imp-open"]'); await page.waitForTimeout(150);
      await page.fill('#impText', '3 Rohr 2,00 m'); await page.click('[data-action="imp-parse"]'); await page.waitForTimeout(150);
      const before = await ev(page, () => state.cart.rohr_200 || 0);
      await page.click('[data-action="imp-apply"]'); await page.waitForTimeout(150);
      const after = await ev(page, () => ({ q: state.cart.rohr_200 || 0, z: /Rohr/.test(document.getElementById('oeZettel').textContent) }));
      if (after.q !== before + 3 || !after.z) p.push('Import im Bearbeiten-Fenster falsch: ' + JSON.stringify([before, after]));
      await ev(page, () => closeOrderEdit());
      return errs(errors, p);
    },
    // Einstellungen: Lager-Standort (nur Chef ändert), Hell/Dunkel pro Gerät, Sprache
    'einstellungen': async ({ page, errors }) => {
      const p = [];
      await page.emulateMedia({ colorScheme: 'dark' });
      await switchRole(page, 'chef');
      const open = async () => { await ev(page, () => { state.menuOpen = true; render(); }); await page.click('[data-action="go-einstellungen"]'); await page.waitForTimeout(300); };
      await open();
      const a = await ev(page, () => ({ v: state.view, lager: !!document.getElementById('lagerAdresse'), back: !!document.querySelector('.view-back'), themes: document.querySelectorAll('[data-action="set-theme"]').length, langs: document.querySelectorAll('.set-langs [data-action="set-lang"]').length }));
      if (a.v !== 'einstellungen' || !a.lager || !a.back || a.themes !== 3 || a.langs !== 5) p.push('Chef-Einstellungen unvollständig: ' + JSON.stringify(a));
      const bg = () => ev(page, () => getComputedStyle(document.body).backgroundColor);
      const bAuto = await bg();
      await page.click('[data-action="set-theme"][data-v="light"]'); await page.waitForTimeout(150);
      const bLight = await bg();
      await page.click('[data-action="set-theme"][data-v="dark"]'); await page.waitForTimeout(150);
      await page.emulateMedia({ colorScheme: 'light' });
      const bDark = await bg();
      await page.click('[data-action="set-theme"][data-v="auto"]'); await page.waitForTimeout(150);
      const bAuto2 = await bg();
      if (bAuto !== 'rgb(12, 22, 31)' || bLight !== 'rgb(242, 244, 246)' || bDark !== 'rgb(12, 22, 31)' || bAuto2 !== 'rgb(242, 244, 246)')
        p.push('Hell/Dunkel falsch: ' + JSON.stringify({ bAuto, bLight, bDark, bAuto2 }));
      await page.click('.set-langs [data-lang="pl"]'); await page.waitForTimeout(150);
      const lang = await ev(page, () => state.lang);
      await page.click('.set-langs [data-lang="de"]'); await page.waitForTimeout(150);
      if (lang !== 'pl') p.push('Sprache nicht umgestellt: ' + lang);
      const bv = await ev(page, () => { state.view = 'app'; state.chefTab = 'bauvorhaben'; state.chefProjekt = null; render(); return !!document.getElementById('lagerAdresse'); });
      if (bv) p.push('Lager-Formular steht noch im Reiter Bauvorhaben');
      await switchRole(page, 'fahrer');
      await open();
      const f = await ev(page, () => ({ v: state.view, input: !!document.getElementById('lagerAdresse'), txt: document.getElementById('app').textContent.includes(t('setLagerOnlyChef')) }));
      if (f.v !== 'einstellungen' || f.input || !f.txt) p.push('Fahrer-Einstellungen falsch: ' + JSON.stringify(f));
      return errs(errors, p);
    },
    // Benachrichtigungen pro Ereignis/Rolle einstellbar (Chef), Version sichtbar, Kalender-Umschalter nur Chef/Fahrer
    'benachrichtigung': async ({ page, errors }) => {
      const p = [];
      await switchRole(page, 'chef');
      await ev(page, () => { goView('einstellungen'); render(); });
      const v = await ev(page, () => ({ rows: document.querySelectorAll('.nf-row').length, want: Object.keys(NOTIFY_EVENTS).length, ver: (document.querySelector('.app-version') || {}).textContent || '' }));
      if (!v.rows || v.rows !== v.want || !/\d{4}\.\d{2}\.\d{2}/.test(v.ver)) p.push('Einstellungen Benachrichtigungen/Version: ' + JSON.stringify(v));
      // Neue Bestellung: Chef abwählen -> nur Lager
      await page.click('[data-action="nf-role"][data-ev="order_new"][data-r="chef"]'); await page.waitForTimeout(200);
      await page.click('[data-action="nf-direct"][data-ev="order_onway"]'); await page.waitForTimeout(200);
      const r = await ev(page, () => {
        const sent = []; const orig = notify; window.notify = (tg, tk) => sent.push({ tg, tk });
        try { notify = (tg, tk) => sent.push({ tg, tk }); } catch (e) {}
        notifyEv('order_new', [], 'nNewOrderT', 'nNewOrderB', {});
        notifyEv('order_onway', ['Max'], 'nOnWayT', 'nOnWayB', {});
        notifyEv('mangel_new', [], 'nMangelT', 'nMangelB', {});
        try { notify = orig; } catch (e) {}
        return { sent, cfg: state.notifyCfg };
      });
      const on = r.sent.find(x => x.tk === 'nNewOrderT'), ow = r.sent.find(x => x.tk === 'nOnWayT'), mg = r.sent.find(x => x.tk === 'nMangelT');
      if (!on || on.tg.roles.join() !== 'lager') p.push('Neue Bestellung nicht nur ans Lager: ' + JSON.stringify(r));
      if (ow) p.push('Unterwegs trotz abgeschaltetem Besteller verschickt');
      if (!mg || mg.tg.roles.join() !== 'chef') p.push('Mangel nicht an Chef: ' + JSON.stringify(mg));
      // Fahrer/Baustelle sehen keine Benachrichtigungs-Einstellungen; Umschalter nur Chef/Fahrer
      await switchRole(page, 'fahrer');
      const f = await ev(page, () => { goView('einstellungen'); render(); const a = document.querySelectorAll('.nf-row').length; goView('calendar'); render(); return { a, sw: !!document.querySelector('.cal-switch'), menu: (state.menuOpen = true, render(), !!document.querySelector('[data-action="go-lkwkalender"]')) }; });
      if (f.a || !f.sw || f.menu) p.push('Fahrer: ' + JSON.stringify(f));
      await switchRole(page, 'baustelle');
      const b = await ev(page, () => { goView('calendar'); render(); return !!document.querySelector('.cal-switch'); });
      if (b) p.push('Baustelle sieht LKW-Umschalter');
      const bk = await ev(page, () => { goView('calendar'); render(); const r = { grid: !!document.querySelector('.dp-wrap'), txt: document.getElementById('app').textContent.includes(t('calNoAccess')) }; state.view = 'app'; state.menuOpen = true; render(); r.menu = !!document.querySelector('[data-action="go-calendar"]'); state.menuOpen = false; render(); return r; });
      if (bk.grid || !bk.txt || bk.menu) p.push('Baustelle sieht Kalender: ' + JSON.stringify(bk));
      return errs(errors, p);
    },
  };
};

