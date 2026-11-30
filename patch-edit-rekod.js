// ==========================================================
// patch-edit-rekod.js  (v1)
// Tambah butang "✏️ Edit" di sebelah ❌ pada setiap baris Rekod IN/OUT.
// Tap Edit -> borang edit muncul dari bawah -> Simpan terus ke Cloud.
// Dimuat selepas patch-rekod.js. Tak ubah kod asal.
// ==========================================================
(function () {
    'use strict';

    var MANUAL = '__manual__';
    var BLANK = '— Tiada / Kosong —';
    var KNOWN = ['tarikh', 'kategori', 'tanaman', 'jenis', 'saluran', 'status', 'kuantiti', 'unit', 'jumlah', 'nota'];

    function $(id) { return document.getElementById(id); }
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function rekodList() {
        return (typeof dataRekod !== 'undefined' && Array.isArray(dataRekod)) ? dataRekod : [];
    }
    function toRM(r) { return parseFloat(String(r.jumlah).replace(/[^0-9.]/g, '')) || 0; }
    function toast(m, t) { if (typeof showToast === 'function') showToast(m, t); }

    // tarikh disimpan sebagai d/m/yyyy (cth 4/10/2026), borang guna yyyy-mm-dd
    function toIso(s) {
        var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(s || '').trim());
        if (!m) return '';
        return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
    }
    function fromIso(s) {
        var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
        if (!m) return '';
        return parseInt(m[3], 10) + '/' + parseInt(m[2], 10) + '/' + m[1];
    }

    function copyOptions(selId, skipValues) {
        var s = $(selId), out = [];
        if (!s) return out;
        for (var i = 0; i < s.options.length; i++) {
            if (skipValues && skipValues.indexOf(s.options[i].value) > -1) continue;
            out.push({ v: s.options[i].value, t: s.options[i].textContent });
        }
        return out;
    }
    function optionsHtml(opts, cur) {
        var found = false, h = '';
        opts.forEach(function (o) {
            if (o.v === cur) found = true;
            h += '<option value="' + esc(o.v) + '"' + (o.v === cur ? ' selected' : '') + '>' + esc(o.t) + '</option>';
        });
        if (!found && cur !== '' && cur != null) {
            h += '<option value="' + esc(cur) + '" selected>' + esc(cur) + '</option>';
        }
        return h;
    }

    // Cari medan "Jenis Pembayaran" (Cash / QR / Online Transfer) tanpa perlu nampak patch-bayaran.js
    function payField() {
        var labels = document.querySelectorAll('#page-rekod label');
        var sel = null;
        for (var i = 0; i < labels.length; i++) {
            if (/jenis pembayaran/i.test(labels[i].textContent) && labels[i].parentNode) {
                var s = labels[i].parentNode.querySelector('select');
                if (s) { sel = s; break; }
            }
        }
        if (!sel) return null;
        var opts = [], vals = [];
        for (var j = 0; j < sel.options.length; j++) {
            opts.push({ v: sel.options[j].value, t: sel.options[j].textContent });
            vals.push(sel.options[j].value);
        }
        var key = null, list = rekodList();
        for (var a = 0; a < list.length && !key; a++) {
            for (var k in list[a]) {
                if (KNOWN.indexOf(k) < 0 && typeof list[a][k] === 'string' && vals.indexOf(list[a][k]) > -1) { key = k; break; }
            }
        }
        if (!key) return null;
        return { key: key, opts: opts };
    }

    function tutupEdit() {
        var ov = $('edit-rekod-overlay');
        if (ov && ov.parentNode) ov.parentNode.removeChild(ov);
    }

    function bukaEditRekod(i) {
        var list = rekodList();
        var r = list[i];
        if (!r) return;
        tutupEdit();

        var pay = payField();
        var tanamanOpts = [{ v: '', t: BLANK }].concat(copyOptions('r-tanaman', ['']));
        var unitOpts = copyOptions('r-unit', [MANUAL]);
        unitOpts.push({ v: MANUAL, t: '✏️ Lain-lain (isi manual)' });
        var inputStyle = 'font-size:16px;';

        var h = '';
        h += '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">' +
             '<div class="card-title" style="margin:0;">✏️ Edit Rekod</div>' +
             '<button id="er-x" style="background:none;border:none;font-size:24px;color:#999;cursor:pointer;">✖</button></div>';
        h += '<div class="form-group"><label>Tarikh</label><input type="date" id="er-tarikh" class="form-control" style="' + inputStyle + '" value="' + esc(toIso(r.tarikh)) + '"></div>';
        h += '<div class="form-group"><label>Kategori Rekod</label><select id="er-kat" class="form-control" style="' + inputStyle + '">' + optionsHtml(copyOptions('r-kategori'), r.kategori) + '</select></div>';
        h += '<div class="form-group" id="er-row-tanaman"><label>Jenis Tanaman</label><select id="er-tanaman" class="form-control" style="' + inputStyle + '">' + optionsHtml(tanamanOpts, r.tanaman || '') + '</select></div>';
        h += '<div class="row"><div class="form-group"><label>Jenis Rekod</label><select id="er-jenis" class="form-control" style="' + inputStyle + '">' +
             '<option value="IN"' + (r.jenis === 'IN' ? ' selected' : '') + '>IN</option>' +
             '<option value="OUT"' + (r.jenis === 'OUT' ? ' selected' : '') + '>OUT</option></select></div>' +
             '<div class="form-group"><label>Saluran</label><select id="er-saluran" class="form-control" style="' + inputStyle + '">' + optionsHtml(copyOptions('r-saluran'), r.saluran || 'Kebun') + '</select></div></div>';
        if (pay) {
            h += '<div class="form-group"><label>Jenis Pembayaran</label><select id="er-pay" class="form-control" style="' + inputStyle + '">' + optionsHtml(pay.opts, r[pay.key] || '') + '</select></div>';
        }
        h += '<div class="form-group"><label>Status Bayaran</label><select id="er-status" class="form-control" style="' + inputStyle + '">' + optionsHtml(copyOptions('r-status'), r.status || 'Selesai') + '</select></div>';
        h += '<div id="er-row-qty"><div class="row"><div class="form-group" style="flex:2;"><label>Kuantiti</label><input type="number" id="er-qty" class="form-control" style="' + inputStyle + '" value="' + esc(r.kuantiti) + '"></div>' +
             '<div class="form-group" style="flex:1;"><label>Unit</label><select id="er-unit" class="form-control" style="' + inputStyle + '">' + optionsHtml(unitOpts, r.unit || 'kg') + '</select></div></div>' +
             '<div class="form-group" id="er-row-unit-manual" style="display:none;"><label>Unit (isi manual)</label><input type="text" id="er-unit-manual" class="form-control" style="' + inputStyle + '" placeholder="Cth: ikat, tray, guni"></div></div>';
        h += '<div class="form-group"><label>Jumlah Keseluruhan (RM)</label><input type="number" step="0.01" id="er-jumlah" class="form-control" style="' + inputStyle + '" value="' + toRM(r).toFixed(2) + '"></div>';
        h += '<div class="form-group"><label>Nota / Keterangan</label><input type="text" id="er-nota" class="form-control" style="' + inputStyle + '" value="' + esc(r.nota || '') + '"></div>';
        h += '<div class="btn-group" style="margin-bottom:10px;"><button class="btn btn-green" id="er-simpan">💾 Simpan Perubahan</button>' +
             '<button class="btn btn-yellow" id="er-batal">Batal</button></div>';

        var ov = document.createElement('div');
        ov.id = 'edit-rekod-overlay';
        ov.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.55);z-index:20000;display:flex;align-items:flex-end;justify-content:center;';
        var box = document.createElement('div');
        box.style.cssText = 'background:#fff;width:100%;max-width:480px;max-height:92%;overflow-y:auto;border-radius:20px 20px 0 0;padding:20px 20px calc(20px + env(safe-area-inset-bottom, 0px));';
        box.innerHTML = h;
        ov.appendChild(box);
        document.body.appendChild(ov);

        function syncKat() {
            var gaji = $('er-kat').value === 'Gaji Pekerja';
            $('er-row-tanaman').style.display = gaji ? 'none' : 'block';
            $('er-row-qty').style.display = gaji ? 'none' : 'block';
        }
        function syncUnit() {
            $('er-row-unit-manual').style.display = ($('er-unit').value === MANUAL) ? 'block' : 'none';
        }
        $('er-kat').addEventListener('change', syncKat);
        $('er-unit').addEventListener('change', syncUnit);
        $('er-x').addEventListener('click', tutupEdit);
        $('er-batal').addEventListener('click', tutupEdit);
        ov.addEventListener('click', function (e) { if (e.target === ov) tutupEdit(); });
        syncKat();
        syncUnit();

        $('er-simpan').addEventListener('click', function () {
            var kat = $('er-kat').value;
            var jumlah = parseFloat($('er-jumlah').value) || 0;
            if (jumlah <= 0) return toast('Masukkan jumlah RM yang sah.', 'error');

            var qty = 1, unit = 'kali', tanaman = '';
            if (kat !== 'Gaji Pekerja') {
                qty = parseFloat($('er-qty').value) || 0;
                if (qty <= 0) return toast('Masukkan kuantiti.', 'error');
                unit = $('er-unit').value;
                if (unit === MANUAL) {
                    unit = $('er-unit-manual').value.trim();
                    if (!unit) return toast('Sila isi unit manual.', 'error');
                }
                tanaman = $('er-tanaman').value;
            }

            var tarikhBaru = fromIso($('er-tarikh').value);
            if (tarikhBaru) r.tarikh = tarikhBaru;
            r.kategori = kat;
            r.tanaman = tanaman;
            r.jenis = $('er-jenis').value;
            r.saluran = $('er-saluran').value;
            r.status = $('er-status').value;
            r.kuantiti = qty;
            r.unit = unit;
            r.jumlah = 'RM ' + jumlah.toFixed(2);
            r.nota = $('er-nota').value;
            if (pay && $('er-pay')) r[pay.key] = $('er-pay').value;

            if (typeof simpanSemuaKeCloud === 'function') simpanSemuaKeCloud();
            tutupEdit();
            if (typeof paparRekod === 'function') paparRekod();
            toast('Rekod berjaya dikemaskini!');
        });
    }
    window.bukaEditRekod = bukaEditRekod;

    // ---------- Letak butang Edit di sebelah ❌ ----------
    function addEditButtons() {
        var tb = $('tbody-rekod');
        if (!tb) return;
        var rows = tb.querySelectorAll('tr');
        var total = rekodList().length;
        for (var n = 0; n < rows.length; n++) {
            (function (tr, pos) {
                var del = tr.querySelector('button[onclick*="padam"]');
                if (!del || tr.querySelector('.btn-edit-rekod')) return;

                var idx = -1;
                var m = /padam\w*\(\s*(\d+)\s*\)/.exec(del.getAttribute('onclick') || '');
                if (m && parseInt(m[1], 10) < total) idx = parseInt(m[1], 10);
                if (idx < 0 && pos < total) idx = pos; // sandaran: ikut susunan baris
                if (idx < 0) return;

                var btn = document.createElement('button');
                btn.className = 'btn-edit-rekod hide-print';
                btn.type = 'button';
                btn.innerHTML = '✏️ Edit';
                btn.style.cssText = 'background:#f57c00;color:#fff;border:none;border-radius:6px;padding:6px 10px;font-size:12px;font-weight:bold;margin-right:12px;cursor:pointer;font-family:inherit;';
                btn.addEventListener('click', function (e) {
                    e.stopPropagation();
                    bukaEditRekod(idx);
                });
                del.parentNode.style.whiteSpace = 'nowrap';
                del.parentNode.insertBefore(btn, del);
            })(rows[n], n);
        }
    }

    var origPapar = window.paparRekod;
    if (typeof origPapar === 'function') {
        window.paparRekod = function () {
            var r = origPapar.apply(this, arguments);
            try { addEditButtons(); } catch (e) { console.log('patch-edit-rekod:', e); }
            return r;
        };
    }

    var tb = $('tbody-rekod');
    if (tb && window.MutationObserver) {
        new MutationObserver(function () {
            try { addEditButtons(); } catch (e) { console.log('patch-edit-rekod:', e); }
        }).observe(tb, { childList: true });
    }

    try { addEditButtons(); } catch (e) { console.log('patch-edit-rekod:', e); }
})();
