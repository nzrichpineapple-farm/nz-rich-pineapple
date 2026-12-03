// ==========================================================
// patch-rekod.js  (v1)
// 1. Jenis Tanaman jadi pilihan (default KOSONG, tak wajib)
// 2. Unit: tambah "pokok", "benih" dan "Lain-lain (isi manual)"
// 3. Kotak Jumlah IN / OUT / Baki + pecahan ikut kategori
// 4. Alat betulkan Jenis Tanaman untuk rekod OUT yang sedia ada
// Fail ini dimuat PALING AKHIR di index.html, tak ubah kod asal.
// ==========================================================
(function () {
    'use strict';

    var BLANK_LABEL = '— Tiada / Kosong —';
    var MANUAL_VALUE = '__manual__';

    function $(id) { return document.getElementById(id); }
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function hasOption(sel, val) {
        for (var i = 0; i < sel.options.length; i++) {
            if (sel.options[i].value === val) return true;
        }
        return false;
    }
    function rekodList() {
        return (typeof dataRekod !== 'undefined' && Array.isArray(dataRekod)) ? dataRekod : [];
    }
    function toRM(r) {
        return parseFloat(String(r.jumlah).replace(/[^0-9.]/g, '')) || 0;
    }

    // ---------- 1 & 2: pilihan Tanaman dan Unit ----------
    var guard = false;
    function ensureOptions() {
        if (guard) return;
        guard = true;
        try {
            var t = $('r-tanaman');
            if (t && !hasOption(t, '')) {
                var b = document.createElement('option');
                b.value = '';
                b.textContent = BLANK_LABEL;
                t.insertBefore(b, t.firstChild);
                t.value = '';
            }
            var u = $('r-unit');
            if (u) {
                ['pokok', 'benih', 'guni'].forEach(function (v) {
                    if (!hasOption(u, v)) {
                        var o = document.createElement('option');
                        o.value = v;
                        o.textContent = v;
                        u.appendChild(o);
                    }
                });
                if (!hasOption(u, MANUAL_VALUE)) {
                    var m = document.createElement('option');
                    m.value = MANUAL_VALUE;
                    m.textContent = '✏️ Lain-lain (isi manual)';
                    u.appendChild(m);
                }
            }
        } finally {
            guard = false;
        }
    }

    function ensureManualBox() {
        if ($('group-unit-manual')) return;
        var row = $('row-kuantiti-unit');
        if (!row) return;
        var g = document.createElement('div');
        g.className = 'form-group';
        g.id = 'group-unit-manual';
        g.style.display = 'none';
        g.innerHTML = '<label>Unit (isi manual)</label>' +
            '<input type="text" id="r-unit-manual" class="form-control" placeholder="Cth: ikat, tray, guni">';
        row.parentNode.insertBefore(g, row.nextSibling);
    }

    function toggleManual() {
        var u = $('r-unit'), g = $('group-unit-manual');
        if (!u || !g) return;
        var row = $('row-kuantiti-unit');
        var rowHidden = row && row.style.display === 'none';
        g.style.display = (u.value === MANUAL_VALUE && !rowHidden) ? 'block' : 'none';
    }

    // ---------- Bungkus fungsi sedia ada ----------
    var origTukar = window.tukarKategori;
    if (typeof origTukar === 'function') {
        window.tukarKategori = function () {
            var r = origTukar.apply(this, arguments);
            ensureOptions();
            var katEl = $('r-kategori');
            var kat = katEl ? katEl.value : '';
            var gt = $('group-tanaman');
            if (gt) gt.style.display = (kat === 'Gaji Pekerja') ? 'none' : 'block';
            if (kat === 'Gaji Pekerja' && $('r-tanaman')) $('r-tanaman').value = '';
            toggleManual();
            return r;
        };
    }

    var origReset = window.resetRekod;
    if (typeof origReset === 'function') {
        window.resetRekod = function () {
            var r = origReset.apply(this, arguments);
            ensureOptions();
            if ($('r-tanaman')) $('r-tanaman').value = '';
            if ($('r-unit-manual')) $('r-unit-manual').value = '';
            toggleManual();
            return r;
        };
    }

    var origSimpan = window.simpanRekod;
    if (typeof origSimpan === 'function') {
        window.simpanRekod = function () {
            ensureOptions();
            var katEl = $('r-kategori');
            var kat = katEl ? katEl.value : '';
            var t = $('r-tanaman');
            if (kat === 'Gaji Pekerja' && t) t.value = '';

            var u = $('r-unit');
            var tmp = null;
            if (u && u.value === MANUAL_VALUE && kat !== 'Gaji Pekerja') {
                var inp = $('r-unit-manual');
                var txt = inp ? inp.value.trim() : '';
                if (!txt) {
                    if (typeof showToast === 'function') showToast('Sila isi unit manual.', 'error');
                    return;
                }
                if (!hasOption(u, txt)) {
                    tmp = document.createElement('option');
                    tmp.value = txt;
                    tmp.textContent = txt;
                    u.appendChild(tmp);
                }
                u.value = txt;
            }

            var before = rekodList().length;
            var r = origSimpan.apply(this, arguments);
            var saved = rekodList().length > before;

            if (tmp && tmp.parentNode) tmp.parentNode.removeChild(tmp);
            if (tmp && !saved && u) {
                // Simpan gagal (cth kuantiti 0): kekalkan pilihan manual supaya tak hilang
                u.value = MANUAL_VALUE;
                toggleManual();
            }
            return r;
        };
    }

    // ---------- 3 & 4: kotak jumlah + alat betulkan ----------
    function ensureTotalCard() {
        if ($('rekod-total-card')) return;
        var anchor = $('print-rekod');
        if (!anchor) return;
        var c = document.createElement('div');
        c.className = 'card hide-print';
        c.id = 'rekod-total-card';
        c.innerHTML =
            '<div class="card-title">📊 Jumlah IN &amp; OUT</div>' +
            '<div class="summary-grid">' +
                '<div class="summary-box box-blue"><p>Jumlah IN (RM)</p><h3 id="rt-in">RM 0.00</h3></div>' +
                '<div class="summary-box box-red"><p>Jumlah OUT (RM)</p><h3 id="rt-out">RM 0.00</h3></div>' +
                '<div class="summary-box box-green" id="rt-baki-box"><p>Baki (IN − OUT)</p><h3 id="rt-baki">RM 0.00</h3></div>' +
                '<div class="summary-box box-dark"><p>Bilangan Rekod</p><h3 id="rt-bil">0</h3></div>' +
            '</div>' +
            '<div class="table-responsive" style="margin-top:10px;">' +
                '<table><thead><tr><th>Kategori</th><th>IN (RM)</th><th>OUT (RM)</th></tr></thead>' +
                '<tbody id="rt-body"></tbody></table>' +
            '</div>' +
            '<details style="margin-top:14px;">' +
                '<summary style="font-weight:bold; color:var(--primary-green); cursor:pointer;">✏️ Betulkan Jenis Tanaman Rekod OUT</summary>' +
                '<p style="font-size:12px; color:#666; margin:8px 0;">Pilih tanaman untuk setiap rekod, atau pilih "Tiada / Kosong". Perubahan terus disimpan.</p>' +
                '<div id="rt-edit"></div>' +
            '</details>';
        anchor.parentNode.insertBefore(c, anchor);

        $('rt-edit').addEventListener('change', function (e) {
            var s = e.target;
            if (!s || s.tagName !== 'SELECT') return;
            var i = parseInt(s.getAttribute('data-i'), 10);
            var list = rekodList();
            if (list[i]) {
                list[i].tanaman = s.value;
                if (typeof simpanSemuaKeCloud === 'function') simpanSemuaKeCloud();
                if (typeof showToast === 'function') showToast('Jenis tanaman rekod dikemaskini.');
            }
        });
    }

    function renderEdit() {
        var box = $('rt-edit');
        if (!box) return;
        var opts = [];
        var ts = $('r-tanaman');
        if (ts) {
            for (var k = 0; k < ts.options.length; k++) {
                if (ts.options[k].value !== '') opts.push(ts.options[k].value);
            }
        }
        var list = rekodList();
        var html = '';
        for (var i = list.length - 1; i >= 0; i--) {
            var r = list[i];
            if (r.jenis !== 'OUT') continue;
            var cur = r.tanaman || '';
            var all = opts.slice();
            if (cur && all.indexOf(cur) === -1) all.push(cur);
            html += '<div class="list-item" style="border-left-color:#d32f2f; padding:10px;">' +
                '<p style="font-size:12px;"><b>' + esc(r.tarikh) + '</b> · ' + esc(r.jumlah) + '</p>' +
                '<p style="font-size:12px; margin-bottom:6px;">' + esc(r.nota || r.kategori) + '</p>' +
                '<select class="form-control" data-i="' + i + '">' +
                '<option value="">' + BLANK_LABEL + '</option>' +
                all.map(function (v) {
                    return '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(v) + '</option>';
                }).join('') +
                '</select></div>';
        }
        box.innerHTML = html || '<p style="text-align:center; color:#999; font-size:13px;">Tiada rekod OUT.</p>';
    }

    function kemaskiniTotalRekod() {
        if (!$('rekod-total-card')) return;
        var list = rekodList();
        var tin = 0, tout = 0, cats = {};
        list.forEach(function (r) {
            var rm = toRM(r);
            var kat = r.kategori || 'Lain-lain';
            if (!cats[kat]) cats[kat] = { i: 0, o: 0 };
            if (r.jenis === 'IN') { tin += rm; cats[kat].i += rm; }
            else { tout += rm; cats[kat].o += rm; }
        });
        var baki = tin - tout;
        $('rt-in').innerText = 'RM ' + tin.toFixed(2);
        $('rt-out').innerText = 'RM ' + tout.toFixed(2);
        $('rt-baki').innerText = 'RM ' + baki.toFixed(2);
        $('rt-bil').innerText = list.length;
        $('rt-baki-box').className = 'summary-box ' + (baki >= 0 ? 'box-green' : 'box-orange');

        var rows = '';
        Object.keys(cats).forEach(function (k) {
            rows += '<tr><td>' + esc(k) + '</td><td style="color:blue; font-weight:bold;">' +
                cats[k].i.toFixed(2) + '</td><td style="color:red; font-weight:bold;">' +
                cats[k].o.toFixed(2) + '</td></tr>';
        });
        $('rt-body').innerHTML = rows || '<tr><td colspan="3" style="text-align:center;">Tiada rekod</td></tr>';
        renderEdit();
    }

    var origRing = window.kemaskiniRingkasan;
    window.kemaskiniRingkasan = function () {
        var r = (typeof origRing === 'function') ? origRing.apply(this, arguments) : undefined;
        try { kemaskiniTotalRekod(); } catch (e) { console.log('patch-rekod:', e); }
        return r;
    };

    var origPapar = window.paparRekod;
    if (typeof origPapar === 'function') {
        window.paparRekod = function () {
            var r = origPapar.apply(this, arguments);
            try { kemaskiniTotalRekod(); } catch (e) { console.log('patch-rekod:', e); }
            return r;
        };
    }

    // ---------- Mula ----------
    ensureManualBox();
    ensureTotalCard();
    ensureOptions();

    var uSel = $('r-unit');
    if (uSel) uSel.addEventListener('change', toggleManual);

    if (window.MutationObserver) {
        ['r-tanaman', 'r-unit'].forEach(function (id) {
            var el = $(id);
            if (el) new MutationObserver(function () { ensureOptions(); }).observe(el, { childList: true });
        });
    }

    if (typeof window.tukarKategori === 'function') window.tukarKategori();
    try { kemaskiniTotalRekod(); } catch (e) { console.log('patch-rekod:', e); }
})();
