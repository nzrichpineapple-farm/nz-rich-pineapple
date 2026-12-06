// ==========================================================
// patch-sewa-bulanan.js  (v3)
// Halaman Sewa Tapak:
//  1. "Jana Rekod Sewa Bulanan": isi nama, bulan mula, bulan akhir, sewa sebulan
//     dan "dibayar sehingga bulan"  -> semua rekod bulanan dijana sekali gus
//     (bulan yang sudah dibayar = Selesai, selepas itu = Belum Bayar)
//  2. Butang "✏️ Edit" pada setiap rekod (ubah nama, tarikh, jumlah, status, nota)
//  3. Butang "✅ Dah Bayar" pada rekod belum bayar (satu tap)
//     Rekod berbilang bulan (cth 1 Okt - 31 Dis, RM750) dikembangkan sebagai 3 bulan
//     dalam penyata, dan ada butang "🔀 Pecah Ikut Bulan" untuk jadikan rekod bulanan sebenar
//  4. Butang "📋 Penyata" : penyata penuh penyewa (bulan dibayar + belum bayar)
//     dalam bentuk dokumen seperti Resit (kepala surat, jadual, jumlah) dan boleh
//     dikongsi sebagai PDF. Butang "Versi Teks" masih ada untuk WhatsApp/salin.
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

    // Senarai bulan ('YYYY-MM') yang dilindungi satu rekod.
    // Tarikh tamat pada hari ke-1 dianggap eksklusif (1 Okt - 1 Nov = Oktober sahaja);
    // selain itu bulan tamat termasuk (1 Okt - 31 Dis = Oktober hingga Disember).
    function bulanRekod(x) {
        var a = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(x.mula || ''));
        var b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(x.tamat || ''));
        if (!a) return [];
        var ym0 = a[1] + '-' + a[2];
        if (!b) return [ym0];
        var akhir = new Date(+b[1], +b[2] - 1, +b[3]);
        if (+b[3] === 1) akhir = new Date(+b[1], +b[2] - 1, 0); // hari terakhir bulan sebelumnya
        var ymAkhir = akhir.getFullYear() + '-' + ('0' + (akhir.getMonth() + 1)).slice(-2);
        if (ymAkhir < ym0) return [ym0];
        return senaraiBulan(ym0, ymAkhir);
    }
    // Pecahkan satu rekod berbilang bulan kepada bahagian bulanan (jumlah dibahagi sama rata)
    function pecahRekod(x) {
        var bulan = bulanRekod(x);
        if (bulan.length < 2) return [x];
        var jumlah = parseFloat(x.harga) || 0;
        var per = Math.round(jumlah / bulan.length * 100) / 100;
        var baki = jumlah;
        return bulan.map(function (ym, i) {
            var h = (i === bulan.length - 1) ? Math.round(baki * 100) / 100 : per;
            baki -= per;
            return { id: x.id, nama: x.nama, tel: x.tel, mula: ym + '-01', tamat: bulanDepan(ym),
                     harga: String(h), status: x.status, nota: x.nota };
        });
    }

    // Bina rekod bulanan (tanpa simpan). Pulangkan {baru, langkau} atau {ralat}
    function binaRekod(p) {
        if (!p.nama) return { ralat: 'Sila isi nama penyewa.' };
        if (!p.dari || !p.hingga) return { ralat: 'Sila pilih bulan mula dan bulan akhir.' };
        if (p.hingga < p.dari) return { ralat: 'Bulan akhir mesti sama atau selepas bulan mula.' };
        var h = parseFloat(p.harga) || 0;
        if (h <= 0) return { ralat: 'Sila isi sewa sebulan.' };

        var ada = {};
        senarai().forEach(function (x) {
            if (kunci(x.nama) === kunci(p.nama)) bulanRekod(x).forEach(function (ym) { ada[ym + '-01'] = 1; });
        });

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
        var d = dataPenyata(rec);
        if (!d) return '';
        var baris = d.rows.map(function (x) {
            var b = belum(x);
            return (b ? '❌ ' : '✅ ') + labelBulan(x.mula) + ' – ' + rm(x.harga) + (b ? ' (BELUM BAYAR)' : ' (dibayar)');
        });
        var t = '*PENYATA SEWA TAPAK*\nNZ Rich Pineapple\n\nPenyewa: *' + rec.nama + '*\n\n' +
            baris.join('\n') + '\n\n' +
            'Jumlah sewa: ' + rm(d.tot) + '\n' +
            'Telah dibayar: ' + rm(d.byr) + ' (' + d.nbyr + ' bulan)\n' +
            '*Belum bayar: ' + rm(d.tun) + ' (' + d.ntun + ' bulan)*\n';
        if (d.akhirByr) t += '\nBayaran terakhir direkod: ' + labelBulan(d.akhirByr.mula);
        if (d.pertamaTun) t += '\nTunggakan bermula: ' + labelBulan(d.pertamaTun.mula);
        t += d.ntun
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

    // ---------- Penyata gaya Resit (pratonton + PDF) ----------
    var SING = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'];
    function tarikhSing(s) {
        var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
        return m ? (+m[3]) + ' ' + SING[+m[2] - 1] + ' ' + m[1] : String(s || '-');
    }
    function tarikhHariIni() {
        var d = new Date();
        return d.getDate() + ' ' + BULAN[d.getMonth()] + ' ' + d.getFullYear();
    }

    // Data penyata satu penyewa (semua rekod nama yang sama, ikut tarikh)
    function dataPenyata(rec) {
        var k = kunci(rec.nama);
        var rows = [];
        senarai().forEach(function (x) { if (kunci(x.nama) === k) rows = rows.concat(pecahRekod(x)); });
        rows.sort(function (a, b) { return String(a.mula) < String(b.mula) ? -1 : 1; });
        if (!rows.length) return null;
        var d = { nama: rec.nama, tel: '', rows: rows, tot: 0, byr: 0, nbyr: 0, tun: 0, ntun: 0, pertamaTun: null, akhirByr: null };
        rows.forEach(function (x) {
            var h = parseFloat(x.harga) || 0;
            if (x.tel && !d.tel) d.tel = x.tel;
            d.tot += h;
            if (belum(x)) { d.tun += h; d.ntun++; if (!d.pertamaTun) d.pertamaTun = x; }
            else { d.byr += h; d.nbyr++; d.akhirByr = x; }
        });
        return d;
    }

    // Kepala surat: salin terus dari resit supaya sama (logo, no. SSM, alamat, telefon)
    function headerSurat() {
        var asal = document.querySelector('#preview-resit .inv-header');
        if (asal) {
            var k = asal.cloneNode(true);
            k.querySelectorAll('[id]').forEach(function (x) { x.removeAttribute('id'); });
            return k.outerHTML;
        }
        return '<div class="inv-header"><div class="inv-header-left"><div><h2>NZ RICH<br>PINEAPPLE</h2>' +
            '<p class="ssm-text">201903344176 (003056084-W)</p></div></div>' +
            '<div class="inv-header-right"><strong>Ladang Nenas Yankee</strong></div></div>';
    }

    function htmlPenyata(d) {
        var baris = d.rows.map(function (x, i) {
            var b = belum(x);
            return '<tr><td>' + (i + 1) + '</td>' +
                '<td><b>' + esc(labelBulan(x.mula)) + '</b></td>' +
                '<td style="font-size:12px;">' + esc(tarikhSing(x.mula)) + ' – ' + esc(tarikhSing(x.tamat)) + '</td>' +
                '<td style="text-align:right;">' + esc((parseFloat(x.harga) || 0).toFixed(2)) + '</td>' +
                '<td style="text-align:center; font-weight:bold; color:' + (b ? '#d32f2f' : '#2e7d32') + ';">' + (b ? 'BELUM BAYAR' : 'DIBAYAR') + '</td></tr>';
        }).join('');
        var tempoh = labelBulan(d.rows[0].mula) + ' – ' + labelBulan(d.rows[d.rows.length - 1].mula);

        return headerSurat() +
            '<div class="inv-title">PENYATA SEWA TAPAK</div>' +
            '<div class="inv-details">' +
                '<div class="inv-details-left"><h4>PENYEWA:</h4><p><strong>' + esc(d.nama) + '</strong></p>' +
                    (d.tel ? '<p>Tel: ' + esc(d.tel) + '</p>' : '') + '</div>' +
                '<div class="inv-details-right"><h4>MAKLUMAT PENYATA:</h4>' +
                    '<p>Tarikh: <strong>' + esc(tarikhHariIni()) + '</strong></p>' +
                    '<p>Tempoh: <strong>' + esc(tempoh) + '</strong></p></div>' +
            '</div>' +
            '<table class="inv-table"><thead><tr>' +
                '<th style="width:9%;">BIL</th><th>BULAN</th><th>TEMPOH</th>' +
                '<th style="text-align:right;">JUMLAH (RM)</th><th style="text-align:center;">STATUS</th>' +
            '</tr></thead><tbody>' + baris + '</tbody></table>' +
            '<div class="inv-totals">' +
                '<p>Jumlah Sewa: <strong>' + rm(d.tot) + '</strong></p>' +
                '<p>Telah Dibayar: <strong>' + rm(d.byr) + '</strong> (' + d.nbyr + ' bulan)</p>' +
                '<p class="inv-grand-total" style="color:' + (d.ntun ? '#d32f2f' : '#2e7d32') + ';">BAKI BELUM BAYAR: ' + rm(d.tun) + ' (' + d.ntun + ' bulan)</p>' +
            '</div>' +
            (d.ntun
                ? '<p style="font-size:12px; margin-top:6px;">Tunggakan bermula: <b>' + esc(labelBulan(d.pertamaTun.mula)) + '</b>' +
                  (d.akhirByr ? ' | Bayaran terakhir direkod: <b>' + esc(labelBulan(d.akhirByr.mula)) + '</b>' : '') + '</p>'
                : '<div style="text-align:right; margin-top:10px;"><div class="stamp-paid">LUNAS / PAID</div></div>') +
            '<div class="inv-footer">' +
                '<p>' + (d.ntun
                    ? 'Mohon jelaskan tunggakan secepat mungkin. Jika ada perbezaan rekod, sila maklumkan kepada kami. Terima kasih.'
                    : 'Semua sewa telah dijelaskan. Terima kasih.') + '</p>' +
                '<div class="inv-signature">NZ Rich Pineapple</div>' +
            '</div>';
    }
    window.sewaPenyataHtml = function (rec) { var d = dataPenyata(rec); return d ? htmlPenyata(d) : ''; };

    // ----- PDF (html2canvas + jsPDF, sama cara dengan PDF resit) -----
    function muatSkrip(src) {
        return new Promise(function (ok, gagal) {
            var sc = document.createElement('script');
            sc.src = src;
            sc.onload = ok;
            sc.onerror = function () { gagal(new Error('Gagal muat ' + src)); };
            document.head.appendChild(sc);
        });
    }
    function sediakanLib() {
        var p = Promise.resolve();
        if (!window.html2canvas) p = p.then(function () { return muatSkrip('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js'); });
        if (!(window.jspdf && window.jspdf.jsPDF)) p = p.then(function () { return muatSkrip('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'); });
        return p;
    }
    // Ambil gambar latar bunga/daun daripada gaya resit, tukar kepada PNG supaya muncul dalam PDF
    function urlLatar(el) {
        var bg = getComputedStyle(el).backgroundImage || '';
        var out = [], re = /url\("([^"]+)"\)/g, m;
        while ((m = re.exec(bg))) out.push(m[1]);
        return out;
    }
    function urlKePng(u, w, h) {
        return new Promise(function (ok) {
            var img = new Image();
            img.onload = function () {
                try {
                    var c = document.createElement('canvas');
                    c.width = w * 2; c.height = h * 2;
                    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
                    ok(c.toDataURL('image/png'));
                } catch (e) { ok(null); }
            };
            img.onerror = function () { ok(null); };
            img.src = u;
        });
    }

    function janaPdfSewa(el, nama) {
        var klon = el.cloneNode(true);
        klon.removeAttribute('id');
        klon.querySelectorAll('[id]').forEach(function (x) { x.removeAttribute('id'); });
        klon.style.cssText = 'position:absolute;left:-10000px;top:0;width:794px;max-width:none;margin:0;border:none;border-radius:0;box-sizing:border-box;padding:30px;font-size:14px;display:flow-root';
        klon.querySelectorAll('a').forEach(function (a) { a.style.color = 'inherit'; a.style.textDecoration = 'none'; });
        klon.querySelectorAll('img').forEach(function (i) { i.setAttribute('crossorigin', 'anonymous'); });

        var urls = urlLatar(el), saiz = [[400, 22], [220, 200], [220, 200]];
        return sediakanLib().then(function () {
            return Promise.all([0, 1, 2].map(function (i) {
                return urls[i] ? urlKePng(urls[i], saiz[i][0], saiz[i][1]) : Promise.resolve(null);
            }));
        }).then(function (png) {
            if (png[0] && png[1] && png[2]) {
                klon.style.setProperty('background-color', '#ffffff', 'important');
                klon.style.setProperty('background-image', 'url(' + png[0] + '),url(' + png[1] + '),url(' + png[2] + ')', 'important');
                klon.style.setProperty('background-repeat', 'repeat-x,no-repeat,no-repeat', 'important');
                klon.style.setProperty('background-position', '0 0,left bottom,right bottom', 'important');
                klon.style.setProperty('background-size', '400px 22px,200px auto,200px auto', 'important');
            } else {
                klon.style.setProperty('background-image', 'none', 'important');
            }
            document.body.appendChild(klon);
            return window.html2canvas(klon, { scale: 2, backgroundColor: '#ffffff', useCORS: true, windowWidth: 794 })
                .then(function (c) { klon.remove(); return c; }, function (e) { klon.remove(); throw e; });
        }).then(function (canvas) {
            var pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
            var lebar = 190, tinggi = 277;
            var skala = lebar / canvas.width;               // mm bagi setiap piksel
            var jumlahMm = canvas.height * skala;
            if (jumlahMm <= tinggi) {
                pdf.addImage(canvas.toDataURL('image/jpeg', 0.95), 'JPEG', 10, 10, lebar, jumlahMm);
            } else {                                         // penyata panjang: sambung ke muka surat seterusnya
                var pxHalaman = Math.floor(tinggi / skala), y = 0, hal = 0;
                while (y < canvas.height) {
                    var h = Math.min(pxHalaman, canvas.height - y);
                    var c2 = document.createElement('canvas');
                    c2.width = canvas.width; c2.height = h;
                    var ctx = c2.getContext('2d');
                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(0, 0, c2.width, h);
                    ctx.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
                    if (hal > 0) pdf.addPage();
                    pdf.addImage(c2.toDataURL('image/jpeg', 0.95), 'JPEG', 10, 10, lebar, h * skala);
                    y += h; hal++;
                }
            }
            var fn = ('NZ Rich Pineapple - Penyata Sewa - ' + nama).replace(/[\\/:*?"<>|]/g, '-') + '.pdf';
            return new File([pdf.output('blob')], fn, { type: 'application/pdf' });
        });
    }

    function panelPdf(file) {
        var url = URL.createObjectURL(file);
        panel('sewa-pdf-panel',
            '<div style="text-align:center;">' +
            '<div style="font-weight:700;color:#2e7d32;font-size:16px">✅ PDF Sedia</div>' +
            '<div style="font-size:12px;color:#666;margin:6px 0 14px;word-break:break-word">' + esc(file.name) + '</div>' +
            '<button id="spdf-kongsi" class="btn btn-green" style="width:100%;margin-bottom:10px">📤 Kongsi / Simpan PDF</button>' +
            '<button id="spdf-buka" class="btn btn-blue" style="width:100%;margin-bottom:10px">👁️ Buka PDF</button>' +
            '<button id="spdf-tutup" class="btn btn-yellow" style="width:100%">Tutup</button></div>');
        $('sewa-pdf-panel').style.zIndex = '20001';
        $('spdf-tutup').addEventListener('click', function () {
            tutup('sewa-pdf-panel');
            setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
        });
        $('spdf-buka').addEventListener('click', function () { window.open(url, '_blank'); });
        $('spdf-kongsi').addEventListener('click', function () {
            if (navigator.canShare && navigator.canShare({ files: [file] })) {
                navigator.share({ files: [file], title: file.name }).catch(function (e) {
                    if (e && e.name !== 'AbortError') window.open(url, '_blank');
                });
            } else {
                window.open(url, '_blank');
            }
        });
    }

    var sedangPdf = false;
    function bukaPenyataDok(rec) {
        var d = dataPenyata(rec);
        if (!d) return toast('Tiada rekod untuk ' + rec.nama + '.', 'error');
        tutup('sewa-dok-overlay');

        var ov = document.createElement('div');
        ov.id = 'sewa-dok-overlay';
        ov.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:#f4f8f4;z-index:20000;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:calc(12px + env(safe-area-inset-top, 0px)) 12px calc(24px + env(safe-area-inset-bottom, 0px));';
        ov.innerHTML =
            '<style>#sewa-dok-overlay a{color:inherit;text-decoration:none;}</style>' +
            '<div style="max-width:560px;margin:0 auto;">' +
                '<div class="btn-group" style="margin-bottom:10px;">' +
                    '<button class="btn btn-green" id="sd-pdf">📤 Kongsi / Simpan PDF</button>' +
                    '<button class="btn btn-blue" id="sd-teks">💬 Versi Teks</button></div>' +
                '<div class="btn-group" style="margin-top:0; margin-bottom:12px;">' +
                    '<button class="btn btn-yellow" id="sd-tutup">✖ Tutup</button></div>' +
                '<div class="card" style="padding:12px;">' +
                    '<div class="invoice-preview" id="sd-dok" style="display:flow-root; margin-top:0;">' + htmlPenyata(d) + '</div>' +
                '</div>' +
            '</div>';
        document.body.appendChild(ov);

        $('sd-tutup').addEventListener('click', function () { tutup('sewa-dok-overlay'); });
        $('sd-teks').addEventListener('click', function () { bukaPenyata(rec); });
        $('sd-pdf').addEventListener('click', function () {
            if (sedangPdf) return;
            sedangPdf = true;
            toast('Menyediakan PDF...');
            janaPdfSewa($('sd-dok'), d.nama).then(function (file) {
                panelPdf(file);
            }).catch(function (e) {
                console.error(e);
                toast('Ralat PDF: ' + (e && e.message ? e.message : e), 'error');
            }).then(function () { sedangPdf = false; });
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

    // Tukar satu rekod berbilang bulan kepada rekod bulanan sebenar
    function pecahKeBulan(r) {
        var bulan = bulanRekod(r);
        if (bulan.length < 2) return;
        var lain = {};
        senarai().forEach(function (x) {
            if (x !== r && kunci(x.nama) === kunci(r.nama)) bulanRekod(x).forEach(function (ym) { lain[ym] = 1; });
        });
        var bertindih = bulan.filter(function (ym) { return lain[ym]; });
        if (bertindih.length) {
            return toast('Tak boleh pecah: ' + bertindih.map(function (ym) { return labelBulan(ym + '-01'); }).join(', ') + ' sudah ada rekod lain.', 'error');
        }
        var bahagian = pecahRekod(r);
        var msg = 'Pecahkan rekod ' + r.nama + ' kepada ' + bahagian.length + ' rekod bulanan?\n\n' +
            bahagian.map(function (x) { return labelBulan(x.mula) + ': ' + rm(x.harga); }).join('\n') +
            '\n\nStatus semua kekal ' + (belum(r) ? 'Belum Bayar' : 'Selesai') +
            '. Selepas itu awak boleh tanda bulan yang sudah dibayar satu demi satu.';
        if (!confirm(msg)) return;
        var idx = senarai().indexOf(r);
        if (idx < 0) return;
        var t0 = Date.now();
        bahagian.forEach(function (x, i) { x.id = String(t0 + i); });
        Array.prototype.splice.apply(senarai(), [idx, 1].concat(bahagian));
        simpan();
        toast('Rekod dipecahkan kepada ' + bahagian.length + ' bulan.');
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
                if (bulanRekod(r).length > 1) {
                    box.appendChild(butang('🔀 Pecah Ikut Bulan', '#7b1fa2', function () { pecahKeBulan(r); }));
                }
                if (belum(r)) {
                    box.appendChild(butang('✅ Dah Bayar', '#388e3c', function () {
                        if (!confirm('Tandakan sewa ' + labelBulan(r.mula) + ' oleh ' + r.nama + ' sebagai SELESAI?')) return;
                        r.status = 'Selesai';
                        simpan();
                        toast('Sewa ditanda selesai.');
                    }));
                }
                box.appendChild(butang('📋 Penyata', '#1976d2', function () { bukaPenyataDok(r); }));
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
