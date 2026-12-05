// ==========================================================
// patch-sewa-bulanan.js  (v1)
// Halaman Sewa Tapak:
//  1. "Jana Rekod Sewa Bulanan": isi nama, bulan mula, bulan akhir, sewa sebulan
//     dan "dibayar sehingga bulan"  -> semua rekod bulanan dijana sekali gus
//     (bulan yang sudah dibayar = Selesai, selepas itu = Belum Bayar)
//  2. Butang "✏️ Edit" pada setiap rekod (ubah nama, tarikh, jumlah, status, nota)
//  3. Butang "✅ Dah Bayar" pada rekod belum bayar (satu tap)
//  4. Butang "📋 Penyata" : penyata penuh penyewa (bulan dibayar + belum bayar)
//     untuk dikongsi melalui WhatsApp / aplikasi lain / salin
// Dimuat paling akhir di index.html. Tak ubah kod asal.
// ==========================================================
(function () {
    'use strict';

    var BULAN = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];

    function $(id) { return document.getElementById(id); }
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function toast(m, t) { if (typeof showToast === 'function') showToast(m, t); }
    function senarai() { return (typeof dataSewa !== 'undefined' && Array.isArray(dataSewa)) ? dataSewa : []; }
    function simpan() {
        if (typeof simpanSemuaKeCloud === 'function') simpanSemuaKeCloud();
        if (typeof paparSewa === 'function') paparSewa();
    }
    function kunci(n) { return String(n || '').trim().toLowerCase(); }
    function belum(x) { return x.status !== 'Selesai'; }
    function rm(n) { return 'RM ' + (parseFloat(n) || 0).toFixed(2); }
    function labelBulan(s) {
        var m = /^(\d{4})-(\d{2})/.exec(String(s || ''));
        return m ? BULAN[+m[2] - 1] + ' ' + m[1] : 'Tarikh tidak diketahui';
    }

    // ---------- Pengiraan bulan ----------
    function bulanDepan(ym) {
        var p = ym.split('-'), y = +p[0], m = +p[1] + 1;
        if (m > 12) { m = 1; y++; }
        return y + '-' + ('0' + m).slice(-2) + '-01';
    }
    function senaraiBulan(a, b) {
        var pa = a.split('-'), pb = b.split('-');
        var y = +pa[0], m = +pa[1], yb = +pb[0], mb = +pb[1], out = [];
        while ((y < yb || (y === yb && m <= mb)) && out.length < 60) {
            out.push(y + '-' + ('0' + m).slice(-2));
            m++;
            if (m > 12) { m = 1; y++; }
        }
        return out;
    }

    // Bina rekod bulanan (tanpa simpan). Pulangkan {baru, langkau} atau {ralat}
    function binaRekod(p) {
        if (!p.nama) return { ralat: 'Sila isi nama penyewa.' };
        if (!p.dari || !p.hingga) return { ralat: 'Sila pilih bulan mula dan bulan akhir.' };
        if (p.hingga < p.dari) return { ralat: 'Bulan akhir mesti sama atau selepas bulan mula.' };
        var h = parseFloat(p.harga) || 0;
        if (h <= 0) return { ralat: 'Sila isi sewa sebulan.' };

        var ada = {};
        senarai().forEach(function (x) { if (kunci(x.nama) === kunci(p.nama)) ada[x.mula] = 1; });

        var baru = [], langkau = 0, t0 = Date.now();
        senaraiBulan(p.dari, p.hingga).forEach(function (ym, i) {
            var mula = ym + '-01';
            if (ada[mula]) { langkau++; return; }
            baru.push({
                id: String(t0 + i),
                nama: p.nama.trim(),
                tel: p.tel || '',
                mula: mula,
                tamat: bulanDepan(ym),
                harga: String(h),
                status: (p.bayarSehingga && ym <= p.bayarSehingga) ? 'Selesai' : 'Belum Bayar',
                nota: p.nota || ''
            });
        });
        return { baru: baru, langkau: langkau };
    }
    window.sewaBinaRekod = binaRekod;

    // ---------- Penyata penyewa ----------
    function binaPenyata(rec) {
        var k = kunci(rec.nama);
        var s = senarai().filter(function (x) { return kunci(x.nama) === k; })
            .sort(function (a, b) { return String(a.mula) < String(b.mula) ? -1 : 1; });
        if (!s.length) return '';

        var tot = 0, byr = 0, nbyr = 0, tun = 0, ntun = 0, baris = [], pertamaTun = null, akhirByr = null;
        s.forEach(function (x) {
            var h = parseFloat(x.harga) || 0;
            tot += h;
            if (belum(x)) { tun += h; ntun++; if (!pertamaTun) pertamaTun = x; }
            else { byr += h; nbyr++; akhirByr = x; }
            baris.push((belum(x) ? '❌ ' : '✅ ') + labelBulan(x.mula) + ' – ' + rm(h) + (belum(x) ? ' (BELUM BAYAR)' : ' (dibayar)'));
        });

        var t = '*PENYATA SEWA TAPAK*\nNZ Rich Pineapple\n\nPenyewa: *' + rec.nama + '*\n\n' +
            baris.join('\n') + '\n\n' +
            'Jumlah sewa: ' + rm(tot) + '\n' +
            'Telah dibayar: ' + rm(byr) + ' (' + nbyr + ' bulan)\n' +
            '*Belum bayar: ' + rm(tun) + ' (' + ntun + ' bulan)*\n';
        if (akhirByr) t += '\nBayaran terakhir direkod: ' + labelBulan(akhirByr.mula);
        if (pertamaTun) t += '\nTunggakan bermula: ' + labelBulan(pertamaTun.mula);
        t += ntun
            ? '\n\nMohon jelaskan tunggakan secepat mungkin. Jika ada perbezaan rekod, sila maklumkan kepada kami. Terima kasih.'
            : '\n\nSemua sewa telah dijelaskan. Terima kasih.';
        return t;
    }
    window.sewaBinaPenyata = binaPenyata;

    // ---------- Panel bawah skrin ----------
    function tutup(id) {
        var o = $(id);
        if (o && o.parentNode) o.parentNode.removeChild(o);
    }
    function panel(id, htmlDalam) {
        tutup(id);
        var ov = document.createElement('div');
        ov.id = id;
        ov.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.55);z-index:20000;display:flex;align-items:flex-end;justify-content:center;';
        var box = document.createElement('div');
        box.style.cssText = 'background:#fff;width:100%;max-width:480px;max-height:92%;overflow-y:auto;border-radius:20px 20px 0 0;padding:20px 20px calc(20px + env(safe-area-inset-bottom, 0px));';
        box.innerHTML = htmlDalam;
        ov.appendChild(box);
        ov.addEventListener('click', function (e) { if (e.target === ov) tutup(id); });
        document.body.appendChild(ov);
        return ov;
    }

    function nomborWa(tel) {
        var d = String(tel || '').replace(/\D/g, '');
        if (!d) return '';
        if (d.indexOf('60') === 0) return d;
        if (d.charAt(0) === '0') return '60' + d.slice(1);
        return '';
    }
    function salin(teks) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            return navigator.clipboard.writeText(teks).then(function () { return true; }, function () { return false; });
        }
        var ta = document.createElement('textarea');
        ta.value = teks;
        document.body.appendChild(ta);
        ta.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        document.body.removeChild(ta);
        return Promise.resolve(ok);
    }

    function bukaPenyata(rec) {
        var teks = binaPenyata(rec);
        if (!teks) return toast('Tiada rekod untuk ' + rec.nama + '.', 'error');
        panel('sewa-penyata-overlay',
            '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">' +
                '<div class="card-title" style="margin:0;">📋 Penyata Sewa</div>' +
                '<button id="sp-x" style="background:none;border:none;font-size:24px;color:#999;cursor:pointer;">✖</button></div>' +
            '<p style="font-size:12px; color:#666; margin-bottom:8px;">Semak dan edit mesej jika perlu, kemudian pilih cara kongsi.</p>' +
            '<textarea id="sp-teks" class="form-control" rows="16" style="font-size:16px; line-height:1.4;"></textarea>' +
            '<div class="btn-group" style="margin-top:12px;">' +
                '<button class="btn btn-wa" id="sp-wa">💬 WhatsApp</button>' +
                '<button class="btn btn-blue" id="sp-share">📤 Kongsi Lain</button></div>' +
            '<div class="btn-group">' +
                '<button class="btn btn-green" id="sp-salin">📋 Salin</button>' +
                '<button class="btn btn-yellow" id="sp-tutup">Tutup</button></div>');
        $('sp-teks').value = teks;
        function t() { return $('sp-teks').value; }
        $('sp-x').addEventListener('click', function () { tutup('sewa-penyata-overlay'); });
        $('sp-tutup').addEventListener('click', function () { tutup('sewa-penyata-overlay'); });
        $('sp-wa').addEventListener('click', function () {
            window.open('https://wa.me/' + nomborWa(rec.tel) + '?text=' + encodeURIComponent(t()), '_blank');
        });
        $('sp-share').addEventListener('click', function () {
            if (navigator.share) {
                navigator.share({ text: t() }).catch(function (e) {
                    if (e && e.name !== 'AbortError') toast('Gagal kongsi. Cuba butang Salin.', 'error');
                });
            } else {
                salin(t()).then(function (ok) { toast(ok ? 'Mesej disalin.' : 'Gagal salin mesej.', ok ? 'success' : 'error'); });
            }
        });
        $('sp-salin').addEventListener('click', function () {
            salin(t()).then(function (ok) { toast(ok ? 'Mesej disalin.' : 'Gagal salin mesej.', ok ? 'success' : 'error'); });
        });
    }

    // ---------- Edit rekod ----------
    function bukaEdit(rec) {
        var s16 = 'font-size:16px;';
        panel('sewa-edit-overlay',
            '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">' +
                '<div class="card-title" style="margin:0;">✏️ Edit Rekod Sewa</div>' +
                '<button id="se-x" style="background:none;border:none;font-size:24px;color:#999;cursor:pointer;">✖</button></div>' +
            '<div class="form-group"><label>Nama Penyewa</label><input type="text" id="se-nama" class="form-control" style="' + s16 + '" value="' + esc(rec.nama) + '"></div>' +
            '<div class="form-group"><label>No. Telefon</label><input type="text" id="se-tel" class="form-control" style="' + s16 + '" value="' + esc(rec.tel) + '" placeholder="012-3456789"></div>' +
            '<div class="row"><div class="form-group"><label>Tarikh Mula</label><input type="date" id="se-mula" class="form-control" style="' + s16 + '" value="' + esc(rec.mula) + '"></div>' +
            '<div class="form-group"><label>Tarikh Tamat</label><input type="date" id="se-tamat" class="form-control" style="' + s16 + '" value="' + esc(rec.tamat) + '"></div></div>' +
            '<div class="row"><div class="form-group"><label>Jumlah Sewa (RM)</label><input type="number" step="0.01" id="se-harga" class="form-control" style="' + s16 + '" value="' + esc(rec.harga) + '"></div>' +
            '<div class="form-group"><label>Status Bayaran</label><select id="se-status" class="form-control" style="' + s16 + '">' +
                '<option value="Selesai"' + (rec.status === 'Selesai' ? ' selected' : '') + '>Selesai (Lunas)</option>' +
                '<option value="Belum Bayar"' + (rec.status !== 'Selesai' ? ' selected' : '') + '>Belum Bayar</option></select></div></div>' +
            '<div class="form-group"><label>Nota Tambahan</label><input type="text" id="se-nota" class="form-control" style="' + s16 + '" value="' + esc(rec.nota) + '"></div>' +
            '<div class="btn-group"><button class="btn btn-green" id="se-simpan">💾 Simpan Perubahan</button>' +
            '<button class="btn btn-yellow" id="se-batal">Batal</button></div>');
        $('se-x').addEventListener('click', function () { tutup('sewa-edit-overlay'); });
        $('se-batal').addEventListener('click', function () { tutup('sewa-edit-overlay'); });
        $('se-simpan').addEventListener('click', function () {
            var nama = $('se-nama').value.trim(), mula = $('se-mula').value, tamat = $('se-tamat').value;
            var h = parseFloat($('se-harga').value) || 0;
            if (!nama || !mula || !tamat) return toast('Sila isi nama, tarikh mula dan tarikh tamat.', 'error');
            if (h <= 0) return toast('Sila isi jumlah sewa yang sah.', 'error');
            rec.nama = nama;
            rec.tel = $('se-tel').value.trim();
            rec.mula = mula;
            rec.tamat = tamat;
            rec.harga = String(h);
            rec.status = $('se-status').value;
            rec.nota = $('se-nota').value.trim();
            tutup('sewa-edit-overlay');
            simpan();
            toast('Rekod sewa dikemaskini!');
        });
    }

    // ---------- Butang pada setiap rekod ----------
    function gaya(bg, warna) {
        return 'background:' + bg + ';color:' + (warna || '#fff') + ';border:none;border-radius:6px;padding:7px 12px;font-size:12px;font-weight:bold;cursor:pointer;font-family:inherit;';
    }
    function butang(teks, bg, fn, warna) {
        var b = document.createElement('button');
        b.type = 'button';
        b.innerHTML = teks;
        b.style.cssText = gaya(bg, warna);
        b.addEventListener('click', fn);
        return b;
    }

    function pasang() {
        var c = $('kandungan-sewa');
        if (!c) return;
        var items = c.querySelectorAll('.list-item');
        for (var n = 0; n < items.length; n++) {
            var it = items[n];
            if (it.querySelector('.sewa-aksi')) continue;
            var del = it.querySelector('button[onclick*="padamSewa"]');
            if (!del) continue;
            var m = /padamSewa\(\s*'([^']+)'\s*\)/.exec(del.getAttribute('onclick') || '');
            if (!m) continue;
            var rec = senarai().filter(function (x) { return x.id === m[1]; })[0];
            if (!rec) continue;

            var box = document.createElement('div');
            box.className = 'sewa-aksi';
            box.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;';
            (function (r) {
                box.appendChild(butang('✏️ Edit', '#f57c00', function () { bukaEdit(r); }));
                if (belum(r)) {
                    box.appendChild(butang('✅ Dah Bayar', '#388e3c', function () {
                        if (!confirm('Tandakan sewa ' + labelBulan(r.mula) + ' oleh ' + r.nama + ' sebagai SELESAI?')) return;
                        r.status = 'Selesai';
                        simpan();
                        toast('Sewa ditanda selesai.');
                    }));
                }
                box.appendChild(butang('📋 Penyata', '#1976d2', function () { bukaPenyata(r); }));
            })(rec);
            del.parentNode.insertBefore(box, del);
        }
    }

    // ---------- Borang "Jana Rekod Sewa Bulanan" ----------
    function pasangBorang() {
        if ($('sewa-bulanan-card')) return;
        var c = $('kandungan-sewa');
        var kadSenarai = c && c.closest('.card');
        if (!kadSenarai) return;

        var s16 = 'font-size:16px;';
        var kad = document.createElement('div');
        kad.className = 'card hide-print';
        kad.id = 'sewa-bulanan-card';
        kad.innerHTML =
            '<details>' +
              '<summary style="font-weight:bold; color:var(--primary-green); cursor:pointer; font-size:16px;">➕ Jana Rekod Sewa Bulanan (banyak bulan sekali gus)</summary>' +
              '<p style="font-size:12px; color:#666; margin:10px 0;">Isi sekali sahaja. Bulan sehingga "Dibayar sehingga" jadi Selesai, bulan selepas itu jadi Belum Bayar. Bulan yang sudah ada rekod untuk penyewa itu dilangkau.</p>' +
              '<div class="form-group"><label>Nama Penyewa</label><input type="text" id="sb-nama" class="form-control" style="' + s16 + '" list="sb-nama-list" placeholder="Cth: Sidek"><datalist id="sb-nama-list"></datalist></div>' +
              '<div class="form-group"><label>No. Telefon</label><input type="text" id="sb-tel" class="form-control" style="' + s16 + '" placeholder="012-3456789"></div>' +
              '<div class="row"><div class="form-group"><label>Dari Bulan</label><input type="month" id="sb-dari" class="form-control" style="' + s16 + '"></div>' +
              '<div class="form-group"><label>Hingga Bulan</label><input type="month" id="sb-hingga" class="form-control" style="' + s16 + '"></div></div>' +
              '<div class="row"><div class="form-group"><label>Sewa Sebulan (RM)</label><input type="number" step="0.01" id="sb-harga" class="form-control" style="' + s16 + '" placeholder="250"></div>' +
              '<div class="form-group"><label>Dibayar Sehingga Bulan</label><input type="month" id="sb-bayar" class="form-control" style="' + s16 + '"></div></div>' +
              '<p style="font-size:12px; color:#666; margin:-6px 0 10px;">Kosongkan "Dibayar Sehingga Bulan" kalau belum ada bulan yang dibayar.</p>' +
              '<div class="form-group"><label>Nota (pilihan)</label><input type="text" id="sb-nota" class="form-control" style="' + s16 + '" placeholder="Cth: Sewa tapak kebun 2 ekar"></div>' +
              '<div class="btn-group"><button class="btn btn-green" id="sb-jana">➕ Jana Rekod</button></div>' +
            '</details>';
        kadSenarai.parentNode.insertBefore(kad, kadSenarai);

        $('sb-nama').addEventListener('change', function () {
            var k = kunci($('sb-nama').value);
            var ada = senarai().filter(function (x) { return kunci(x.nama) === k && x.tel; })[0];
            if (ada && !$('sb-tel').value) $('sb-tel').value = ada.tel;
        });

        $('sb-jana').addEventListener('click', function () {
            var p = {
                nama: $('sb-nama').value.trim(), tel: $('sb-tel').value.trim(),
                dari: $('sb-dari').value, hingga: $('sb-hingga').value,
                harga: $('sb-harga').value, bayarSehingga: $('sb-bayar').value,
                nota: $('sb-nota').value.trim()
            };
            var r = binaRekod(p);
            if (r.ralat) return toast(r.ralat, 'error');
            if (!r.baru.length) return toast('Semua bulan itu sudah ada dalam rekod.', 'error');
            var sel = r.baru.filter(function (x) { return !belum(x); }).length;
            var bel = r.baru.length - sel;
            var msg = 'Jana ' + r.baru.length + ' rekod untuk ' + p.nama + '?\n\n' +
                'Sudah bayar: ' + sel + ' bulan\n' +
                'Belum bayar: ' + bel + ' bulan (' + rm(bel * (parseFloat(p.harga) || 0)) + ')' +
                (r.langkau ? '\n\n' + r.langkau + ' bulan dilangkau kerana rekod sudah ada.' : '');
            if (!confirm(msg)) return;
            r.baru.forEach(function (x) { senarai().push(x); });
            simpan();
            toast(r.baru.length + ' rekod sewa dijana!');
            $('sb-dari').value = '';
            $('sb-hingga').value = '';
            $('sb-bayar').value = '';
            $('sb-nota').value = '';
        });
    }

    function kemasSenaraiNama() {
        var dl = $('sb-nama-list');
        if (!dl) return;
        var sudah = {}, h = '';
        senarai().forEach(function (x) {
            var k = kunci(x.nama);
            if (k && !sudah[k]) { sudah[k] = 1; h += '<option value="' + esc(x.nama) + '"></option>'; }
        });
        dl.innerHTML = h;
    }

    function semua() {
        pasangBorang();
        kemasSenaraiNama();
        pasang();
    }

    var origPapar = window.paparSewa;
    if (typeof origPapar === 'function') {
        window.paparSewa = function () {
            var r = origPapar.apply(this, arguments);
            try { semua(); } catch (e) { console.log('patch-sewa-bulanan:', e); }
            return r;
        };
    }

    var c = $('kandungan-sewa');
    if (c && window.MutationObserver) {
        new MutationObserver(function () {
            try { semua(); } catch (e) { console.log('patch-sewa-bulanan:', e); }
        }).observe(c, { childList: true });
    }

    try { semua(); } catch (e) { console.log('patch-sewa-bulanan:', e); }
})();
