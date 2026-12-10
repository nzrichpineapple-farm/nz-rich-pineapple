// ==========================================================
// patch-ringkasan.js  (v3)
// Halaman Utama > Ringkasan Utama: ketik mana-mana kotak (Baki Kebun / Cash,
// Baki Online / QR, Baki Shopee, Hutang Pelanggan, Hutang Kita, Jumlah IN,
// Jumlah OUT, Jumlah Jualan, Kos Modal) untuk lihat SENARAI TRANSAKSI yang
// membentuk nombor itu.
//
// Dalam senarai:
//  - ✏️ Edit pada setiap transaksi (guna borang edit sedia ada)
//  - pilihan "Jenis Pembayaran" terus pada setiap baris (Cash / QR / Online Transfer)
//  - tanda kotak beberapa transaksi dan tukar jenis pembayaran sekali gus
//  - jumlah senarai disemak dengan nombor pada kotak (✅ sama / ⚠️ tak sama)
//
// Dimuat paling akhir di index.html. Tak ubah kod asal.
// ==========================================================
(function () {
    'use strict';

    function $(id) { return document.getElementById(id); }
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function toast(m, t) { if (typeof showToast === 'function') showToast(m, t); }
    function rekodList() { return (typeof dataRekod !== 'undefined' && Array.isArray(dataRekod)) ? dataRekod : []; }
    function toRM(r) { return parseFloat(String(r.jumlah).replace(/[^0-9.]/g, '')) || 0; }
    function rm(n) { return 'RM ' + Number(n).toFixed(2); }

    var KNOWN = ['tarikh', 'kategori', 'tanaman', 'jenis', 'saluran', 'status', 'kuantiti', 'unit', 'jumlah', 'nota'];

    // Takrif setiap kotak: re = padanan teks label pada kotak
    var KOTAK = [
        { re: /baki kebun/i,        kunci: 'kebun',      tajuk: 'Baki Kebun / Cash',  baki: true },
        { re: /baki online/i,       kunci: 'online',     tajuk: 'Baki Online / QR',   baki: true },
        { re: /baki shopee/i,       kunci: 'shopee',     tajuk: 'Baki Shopee',        baki: true },
        { re: /hutang pelanggan/i,  kunci: 'hutangPel',  tajuk: 'Hutang Pelanggan',   baki: false },
        { re: /hutang kita/i,       kunci: 'hutangKita', tajuk: 'Hutang Kita',        baki: false },
        { re: /jumlah in/i,         kunci: 'in',         tajuk: 'Jumlah IN',          baki: false },
        { re: /jumlah out/i,        kunci: 'out',        tajuk: 'Jumlah OUT',         baki: false },
        { re: /jumlah jualan/i,     kunci: 'jualan',     tajuk: 'Jumlah Jualan',      baki: false },
        { re: /kos modal/i,         kunci: 'modal',      tajuk: 'Kos Modal',          baki: false },
        { re: /^\s*hutang/i,        kunci: 'hutangPel',  tajuk: 'Hutang',             baki: false }
    ];

    // ---------- Medan "Jenis Pembayaran" (dikesan, tanpa perlu nampak patch-bayaran.js) ----------
    function payInfo() {
        // Medan sebenar daripada patch-bayaran.js: pilihan #r-bayar, disimpan sebagai r.jenisBayar
        var sb = $('r-bayar');
        if (sb && sb.tagName === 'SELECT') {
            var o2 = [];
            for (var q = 0; q < sb.options.length; q++) o2.push({ v: sb.options[q].value, t: sb.options[q].textContent });
            if (o2.length) return { key: 'jenisBayar', opts: o2 };
        }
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
        return key ? { key: key, opts: opts } : null;
    }

    // ---------- Pengelasan transaksi ----------
    // Shopee = Baki Shopee sahaja. Selain itu: Cash = Baki Kebun, QR / Online Transfer = Baki Online.
    function ember(r, pay) {
        if (String(r.saluran || 'Kebun') === 'Shopee') return 'shopee';
        var p = (pay && r[pay.key]) ? String(r[pay.key]) : '';
        if (p === 'QR' || p === 'Online Transfer') return 'online';
        if (p === 'Cash') return 'kebun';
        return r.saluran === 'Live' ? 'online' : 'kebun'; // rekod lama tanpa jenis bayaran
    }
    function padan(kunci, r, pay) {
        switch (kunci) {
            case 'kebun': case 'online': case 'shopee': return ember(r, pay) === kunci;
            case 'hutangPel':  return r.jenis === 'IN' && r.status === 'Hutang';
            case 'hutangKita': return r.jenis === 'OUT' && r.status === 'Hutang';
            case 'in':     return r.jenis === 'IN';
            case 'out':    return r.jenis !== 'IN';
            case 'jualan': return r.kategori === 'Tanaman' && r.jenis === 'IN';
            case 'modal':  return r.kategori === 'Lain-lain / Modal' && r.jenis !== 'IN';
        }
        return false;
    }
    window.ringkasanUji = { ember: ember, padan: padan };

    function tarikhKunci(s) {
        var t = String(s || '').trim(), m;
        if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t))) return (+m[3]) * 10000 + (+m[2]) * 100 + (+m[1]);
        if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t))) return (+m[1]) * 10000 + (+m[2]) * 100 + (+m[3]);
        return 0;
    }

    // Nombor yang dipaparkan pada kotak (untuk semakan silang)
    function nilaiKotak(def) {
        var boxes = document.querySelectorAll('#page-utama .summary-box');
        for (var i = 0; i < boxes.length; i++) {
            var p = boxes[i].querySelector('p'), h = boxes[i].querySelector('h3');
            if (p && h && def.re.test(p.textContent)) return parseFloat(String(h.textContent).replace(/[^0-9.\-]/g, ''));
        }
        return NaN;
    }

    // ---------- Panel senarai ----------
    var aktif = null; // { def, pilih: {indeks:true} }

    function tutup() {
        var o = $('ringkasan-overlay');
        if (o && o.parentNode) o.parentNode.removeChild(o);
        aktif = null;
    }

    function selectBayar(pay, cur, dataAttr) {
        var h = '<select ' + dataAttr + ' class="form-control" style="font-size:16px; padding:8px; flex:1; min-width:0;">';
        var jumpa = false;
        pay.opts.forEach(function (o) {
            if (o.v === cur) jumpa = true;
            h += '<option value="' + esc(o.v) + '"' + (o.v === cur ? ' selected' : '') + '>' + esc(o.t) + '</option>';
        });
        if (!jumpa) h += '<option value="" selected>— belum ditetapkan —</option>';
        return h + '</select>';
    }

    // Peraturan kotak (daripada patch-hutang.js): transaksi berstatus "Hutang" TIDAK dikira dalam
    // Baki Kebun / Online / Shopee, Jumlah IN dan Jumlah OUT. Jumlah Jualan dan Kos Modal
    // mengira semuanya. Kotak Hutang Pelanggan / Hutang Kita pula khusus untuk transaksi hutang.
    function abaikanHutang(def) {
        return def.baki || def.kunci === 'in' || def.kunci === 'out';
    }
    function hitung(def, rows) {
        var tin = 0, tout = 0, abaikan = 0, ex = abaikanHutang(def);
        rows.forEach(function (x) {
            var r = x.r, masuk = r.jenis === 'IN';
            x.abaikan = ex && r.status === 'Hutang';
            if (x.abaikan) { abaikan += toRM(r); return; }
            if (masuk) tin += toRM(r); else tout += toRM(r);
        });
        return { tin: tin, tout: tout, jumlah: def.baki ? (tin - tout) : (tin + tout), abaikanJumlah: abaikan };
    }
    window.ringkasanUji.hitung = hitung;

    function renderList() {
        if (!aktif || !$('rk-senarai')) return;
        var def = aktif.def, pay = payInfo(), list = rekodList();
        var rows = [];
        list.forEach(function (r, i) { if (padan(def.kunci, r, pay)) rows.push({ r: r, i: i }); });
        rows.sort(function (a, b) {
            var d = tarikhKunci(b.r.tarikh) - tarikhKunci(a.r.tarikh);
            return d !== 0 ? d : b.i - a.i;
        });

        // Buang pilihan yang tak lagi kelihatan
        var nampak = {};
        rows.forEach(function (x) { nampak[x.i] = 1; });
        Object.keys(aktif.pilih).forEach(function (k) { if (!nampak[k]) delete aktif.pilih[k]; });

        var kotak = nilaiKotak(def);
        var hasil = hitung(def, rows);
        var padanKotak = !isNaN(kotak) && Math.abs(hasil.jumlah - kotak) < 0.005;
        var tin = hasil.tin, tout = hasil.tout, jumlah = hasil.jumlah;
        var semak = '';
        if (!isNaN(kotak)) {
            semak = padanKotak
                ? '<span style="color:#2e7d32;">✅ Sama dengan nombor pada kotak (' + rm(kotak) + ')</span>'
                : '<span style="color:#d32f2f;">⚠️ Kotak papar ' + rm(kotak) + ' tetapi senarai ini ' + rm(jumlah) + '. Tangkap skrin ini dan hantar kepada Claude untuk dipadankan.</span>';
        }
        if (hasil.abaikanJumlah > 0) {
            semak += '<br><span style="color:#666;">ℹ️ Transaksi berhutang (belum dibayar) bernilai ' + rm(hasil.abaikanJumlah) + ' tidak dikira dalam kotak ini. Ia ditanda kelabu di bawah.</span>';
        }

        $('rk-tajuk').textContent = def.tajuk;
        $('rk-ringkas').innerHTML =
            '<div class="card" style="padding:14px;">' +
              (def.baki
                ? '<p style="font-size:13px;">Masuk (IN): <b style="color:#1976d2;">' + rm(tin) + '</b> &nbsp;−&nbsp; Keluar (OUT): <b style="color:#d32f2f;">' + rm(tout) + '</b></p>' +
                  '<p style="font-size:20px; font-weight:bold; color:var(--primary-green); margin:4px 0;">Baki: ' + rm(jumlah) + '</p>'
                : '<p style="font-size:20px; font-weight:bold; color:var(--primary-green); margin:4px 0;">Jumlah: ' + rm(jumlah) + '</p>') +
              '<p style="font-size:12px; color:#666;">' + rows.length + ' transaksi</p>' +
              '<p style="font-size:12px; margin-top:4px;">' + semak + '</p>' +
            '</div>';

        var h = '';
        if (pay && rows.length) {
            var semua = rows.every(function (x) { return aktif.pilih[x.i]; });
            h += '<label style="display:flex; align-items:center; gap:8px; font-size:14px; font-weight:bold; margin:4px 0 10px;">' +
                 '<input type="checkbox" id="rk-semua" style="width:20px;height:20px;"' + (semua ? ' checked' : '') + '> Pilih semua (' + rows.length + ')</label>';
        }
        rows.forEach(function (x) {
            var r = x.r, masuk = r.jenis === 'IN';
            var label = r.nota || (r.kategori === 'Tanaman' ? r.tanaman : r.kategori) || '-';
            var butir = [r.tarikh, r.kategori].concat(r.tanaman && r.tanaman !== 'N/A' ? [r.tanaman] : [])
                .concat([r.saluran || 'Kebun'], r.status === 'Hutang' ? [x.abaikan ? 'HUTANG (tak dikira dalam kotak)' : 'HUTANG'] : []).join(' · ');
            h += '<div class="list-item" style="border-left-color:' + (masuk ? '#1976d2' : '#d32f2f') + '; padding:10px; margin-bottom:8px;' + (x.abaikan ? ' opacity:.6;' : '') + '">' +
                '<div style="display:flex; gap:8px; align-items:flex-start;">' +
                  (pay ? '<input type="checkbox" data-sel="' + x.i + '" style="width:20px;height:20px;margin-top:2px;flex:none;"' + (aktif.pilih[x.i] ? ' checked' : '') + '>' : '') +
                  '<div style="flex:1; min-width:0;">' +
                    '<div style="display:flex; justify-content:space-between; gap:8px;">' +
                      '<b style="font-size:14px; word-break:break-word;">' + esc(label) + '</b>' +
                      '<b style="color:' + (masuk ? '#1976d2' : '#d32f2f') + '; white-space:nowrap;">' + (masuk ? 'IN ' : 'OUT ') + esc(r.jumlah) + '</b></div>' +
                    '<div style="font-size:12px; color:#666; margin-top:2px;">' + esc(butir) + '</div>' +
                    '<div style="display:flex; gap:8px; margin-top:8px; align-items:center;">' +
                      (pay ? selectBayar(pay, r[pay.key] || '', 'data-pay="' + x.i + '"') : '') +
                      '<button type="button" data-edit="' + x.i + '" style="background:#f57c00;color:#fff;border:none;border-radius:6px;padding:9px 12px;font-size:13px;font-weight:bold;cursor:pointer;font-family:inherit;flex:none;">✏️ Edit</button>' +
                      (r.status === 'Hutang' ? '<button type="button" data-lunas="' + x.i + '" style="background:#2e7d32;color:#fff;border:none;border-radius:6px;padding:9px 12px;font-size:13px;font-weight:bold;cursor:pointer;font-family:inherit;flex:none;">✅ Lunas</button>' : '') +
                    '</div>' +
                  '</div>' +
                '</div></div>';
        });
        $('rk-senarai').innerHTML = h || '<p style="text-align:center; color:#999; padding:20px;">Tiada transaksi dalam kotak ini.</p>';

        if (!pay && rows.length) {
            $('rk-senarai').insertAdjacentHTML('afterbegin',
                '<p style="font-size:12px; color:#666; margin-bottom:8px;">Medan Jenis Pembayaran tak dikesan, jadi hanya butang Edit tersedia.</p>');
        }
        kemasBar(pay);
    }

    function kemasBar(pay) {
        var bar = $('rk-bar');
        if (!bar || !aktif) return;
        var n = Object.keys(aktif.pilih).length;
        bar.style.display = (pay && n > 0) ? 'block' : 'none';
        if (pay && n > 0) {
            $('rk-n').textContent = n + ' dipilih';
            var sel = $('rk-pay');
            if (!sel.options.length) {
                pay.opts.forEach(function (o) {
                    if (o.v === '') return;
                    var op = document.createElement('option');
                    op.value = o.v; op.textContent = o.t;
                    sel.appendChild(op);
                });
            }
        }
    }

    function simpanDanSegar() {
        if (typeof simpanSemuaKeCloud === 'function') simpanSemuaKeCloud();
        if (typeof paparRekod === 'function') paparRekod();
        renderList();
    }

    function buka(def) {
        tutup();
        aktif = { def: def, pilih: {} };
        var ov = document.createElement('div');
        ov.id = 'ringkasan-overlay';
        ov.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:#f4f8f4;z-index:20000;overflow-y:auto;-webkit-overflow-scrolling:touch;';
        ov.innerHTML =
            '<div style="max-width:560px; margin:0 auto; padding:calc(12px + env(safe-area-inset-top, 0px)) 12px 24px;">' +
                '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">' +
                    '<div class="card-title" style="margin:0;" id="rk-tajuk"></div>' +
                    '<button id="rk-x" style="background:#fff;border:1px solid #ccc;border-radius:50%;width:38px;height:38px;font-size:18px;color:#666;cursor:pointer;">✖</button></div>' +
                '<div id="rk-ringkas"></div>' +
                '<div id="rk-senarai"></div>' +
            '</div>' +
            '<div id="rk-bar" style="display:none; position:sticky; bottom:0; background:#fff; box-shadow:0 -3px 12px rgba(0,0,0,0.15);">' +
                '<div style="max-width:560px; margin:0 auto; padding:10px 12px calc(10px + env(safe-area-inset-bottom, 0px)); display:flex; gap:8px; align-items:center;">' +
                    '<span id="rk-n" style="font-size:13px; font-weight:bold; white-space:nowrap;"></span>' +
                    '<select id="rk-pay" class="form-control" style="font-size:16px; padding:8px; flex:1; min-width:0;"></select>' +
                    '<button class="btn btn-green" id="rk-tukar" style="flex:none; padding:10px 14px;">Tukar</button>' +
                '</div></div>';
        document.body.appendChild(ov);

        $('rk-x').addEventListener('click', tutup);

        // Perubahan pada senarai (tanda kotak / pilih jenis pembayaran)
        $('rk-senarai').addEventListener('change', function (e) {
            var t = e.target, pay = payInfo();
            if (!aktif || !t) return;
            if (t.id === 'rk-semua') {
                var tanda = t.checked;
                var kotakList = $('rk-senarai').querySelectorAll('input[data-sel]');
                for (var k = 0; k < kotakList.length; k++) {
                    var idx = kotakList[k].getAttribute('data-sel');
                    if (tanda) aktif.pilih[idx] = true; else delete aktif.pilih[idx];
                }
                renderList();
            } else if (t.hasAttribute('data-sel')) {
                var i = t.getAttribute('data-sel');
                if (t.checked) aktif.pilih[i] = true; else delete aktif.pilih[i];
                kemasBar(pay);
            } else if (t.hasAttribute('data-pay') && pay) {
                var rec = rekodList()[parseInt(t.getAttribute('data-pay'), 10)];
                if (rec) {
                    rec[pay.key] = t.value;
                    toast('Jenis pembayaran dikemaskini.');
                    simpanDanSegar();
                }
            }
        });
        // Butang Lunas (guna fungsi tandaLunas daripada patch-hutang.js)
        $('rk-senarai').addEventListener('click', function (e) {
            var l = e.target.closest('button[data-lunas]');
            if (!l) return;
            if (typeof window.tandaLunas === 'function') window.tandaLunas(parseInt(l.getAttribute('data-lunas'), 10));
            else toast('Butang Lunas belum dipasang (patch-hutang.js).', 'error');
        });
        // Butang Edit
        $('rk-senarai').addEventListener('click', function (e) {
            var b = e.target.closest('button[data-edit]');
            if (!b) return;
            if (typeof window.bukaEditRekod === 'function') window.bukaEditRekod(parseInt(b.getAttribute('data-edit'), 10));
            else toast('Borang edit belum dipasang (patch-edit-rekod.js).', 'error');
        });
        // Tukar beramai-ramai
        $('rk-tukar').addEventListener('click', function () {
            var pay = payInfo();
            if (!pay || !aktif) return;
            var idxs = Object.keys(aktif.pilih);
            if (!idxs.length) return;
            var nilai = $('rk-pay').value, teks = $('rk-pay').options[$('rk-pay').selectedIndex].textContent;
            if (!confirm('Tukar jenis pembayaran ' + idxs.length + ' transaksi kepada ' + teks + '?')) return;
            var list = rekodList();
            idxs.forEach(function (i) { if (list[i]) list[i][pay.key] = nilai; });
            aktif.pilih = {};
            toast(idxs.length + ' transaksi dikemaskini.');
            simpanDanSegar();
        });

        renderList();
    }

    // ---------- Sambung ke kotak pada halaman Utama ----------
    function pasang() {
        if (!$('rk-gaya')) {
            var st = document.createElement('style');
            st.id = 'rk-gaya';
            st.textContent = '#page-utama .summary-box{cursor:pointer;-webkit-tap-highlight-color:transparent;} #page-utama .summary-box:active{filter:brightness(.92);}';
            document.head.appendChild(st);
        }
        if (!$('rk-hint')) {
            var titles = document.querySelectorAll('#page-utama .card-title');
            for (var i = 0; i < titles.length; i++) {
                if (/ringkasan utama/i.test(titles[i].textContent)) {
                    var p = document.createElement('p');
                    p.id = 'rk-hint';
                    p.style.cssText = 'font-size:12px; color:#666; margin:-6px 0 10px;';
                    p.textContent = '👆 Ketik mana-mana kotak untuk lihat transaksi di dalamnya.';
                    titles[i].parentNode.insertBefore(p, titles[i].nextSibling);
                    break;
                }
            }
        }
    }

    var halaman = $('page-utama');
    if (halaman) {
        halaman.addEventListener('click', function (e) {
            var b = e.target.closest('.summary-box');
            if (!b) return;
            var p = b.querySelector('p');
            var teks = p ? p.textContent : '';
            var def = KOTAK.filter(function (k) { return k.re.test(teks); })[0];
            if (def) buka(def);
        });
    }

    // Segar semula senarai bila data berubah (cth selepas edit)
    var origRing = window.kemaskiniRingkasan;
    window.kemaskiniRingkasan = function () {
        var r = (typeof origRing === 'function') ? origRing.apply(this, arguments) : undefined;
        try { if (aktif) renderList(); } catch (e) { console.log('patch-ringkasan:', e); }
        return r;
    };

    try { pasang(); } catch (e) { console.log('patch-ringkasan:', e); }
})();
