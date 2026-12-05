// ==========================================================
// patch-sewa-kongsi.js  (v1)
// Halaman Sewa Tapak: butang "📤 Kongsi" pada setiap rekod yang BELUM BAYAR.
// Ia sediakan mesej peringatan untuk penyewa itu, dengan senarai bulan yang
// belum dijelaskan, tarikh tempoh sewa, harga setiap bulan dan jumlah keseluruhan.
// Mesej boleh disunting sebelum dihantar melalui WhatsApp / aplikasi lain / salin.
//
// Dimuat paling akhir di index.html. Tak ubah kod asal.
// ==========================================================
(function () {
    'use strict';

    var BULAN = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
    var SING = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'];

    function $(id) { return document.getElementById(id); }
    function toast(m, t) { if (typeof showToast === 'function') showToast(m, t); }

    function senaraiSewa() {
        return (typeof dataSewa !== 'undefined' && Array.isArray(dataSewa)) ? dataSewa : [];
    }
    function belumBayar(x) { return x.status !== 'Selesai'; }

    function parseTarikh(s) {
        var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
        return m ? { y: +m[1], m: +m[2], d: +m[3] } : null;
    }
    function tarikhPendek(s) {
        var t = parseTarikh(s);
        return t ? t.d + ' ' + SING[t.m - 1] + ' ' + t.y : String(s || '-');
    }
    function labelBulan(s) {
        var t = parseTarikh(s);
        return t ? BULAN[t.m - 1] + ' ' + t.y : 'Tarikh tidak diketahui';
    }
    function rm(n) { return 'RM ' + (parseFloat(n) || 0).toFixed(2); }

    // ---------- Bina mesej peringatan untuk satu penyewa ----------
    function binaTeks(rec) {
        var kunci = String(rec.nama || '').trim().toLowerCase();
        var senarai = senaraiSewa().filter(function (x) {
            return String(x.nama || '').trim().toLowerCase() === kunci && belumBayar(x);
        }).sort(function (a, b) { return String(a.mula) < String(b.mula) ? -1 : 1; });
        if (!senarai.length) return '';

        var jumlah = 0, baris = [];
        senarai.forEach(function (x, i) {
            jumlah += parseFloat(x.harga) || 0;
            baris.push((i + 1) + '. *' + labelBulan(x.mula) + '*\n' +
                '   ' + tarikhPendek(x.mula) + ' – ' + tarikhPendek(x.tamat) + '\n' +
                '   ' + rm(x.harga) + ' (belum bayar)');
        });

        return '*PERINGATAN SEWA TAPAK*\n' +
            'NZ Rich Pineapple\n\n' +
            'Salam ' + rec.nama + ',\n\n' +
            'Untuk rujukan, berikut sewa tapak yang masih belum dijelaskan:\n\n' +
            baris.join('\n\n') + '\n\n' +
            '*Jumlah belum bayar: ' + rm(jumlah) + '*\n\n' +
            'Mohon jelaskan secepat mungkin. Jika sudah membayar, sila maklumkan kepada kami. Terima kasih.';
    }
    window.sewaBinaTeks = binaTeks;

    // ---------- Nombor WhatsApp (Malaysia) ----------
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

    // ---------- Panel kongsi ----------
    function tutup() {
        var o = $('sewa-kongsi-overlay');
        if (o && o.parentNode) o.parentNode.removeChild(o);
    }

    function buka(rec) {
        var teks = binaTeks(rec);
        if (!teks) return toast('Tiada sewa belum bayar untuk ' + rec.nama + '.', 'error');
        tutup();

        var ov = document.createElement('div');
        ov.id = 'sewa-kongsi-overlay';
        ov.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.55);z-index:20000;display:flex;align-items:flex-end;justify-content:center;';
        var box = document.createElement('div');
        box.style.cssText = 'background:#fff;width:100%;max-width:480px;max-height:92%;overflow-y:auto;border-radius:20px 20px 0 0;padding:20px 20px calc(20px + env(safe-area-inset-bottom, 0px));';
        box.innerHTML =
            '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">' +
                '<div class="card-title" style="margin:0;">📤 Kongsi Peringatan Sewa</div>' +
                '<button id="sk-x" style="background:none;border:none;font-size:24px;color:#999;cursor:pointer;">✖</button></div>' +
            '<p style="font-size:12px; color:#666; margin-bottom:8px;">Semak dan edit mesej jika perlu, kemudian pilih cara kongsi.</p>' +
            '<textarea id="sewa-teks" class="form-control" rows="14" style="font-size:16px; line-height:1.4;"></textarea>' +
            '<div class="btn-group" style="margin-top:12px;">' +
                '<button class="btn btn-wa" id="sk-wa">💬 WhatsApp</button>' +
                '<button class="btn btn-blue" id="sk-share">📤 Kongsi Lain</button>' +
            '</div>' +
            '<div class="btn-group">' +
                '<button class="btn btn-green" id="sk-salin">📋 Salin</button>' +
                '<button class="btn btn-yellow" id="sk-tutup">Tutup</button>' +
            '</div>';
        ov.appendChild(box);
        document.body.appendChild(ov);
        $('sewa-teks').value = teks;

        function teksSemasa() { return $('sewa-teks').value; }

        $('sk-x').addEventListener('click', tutup);
        $('sk-tutup').addEventListener('click', tutup);
        ov.addEventListener('click', function (e) { if (e.target === ov) tutup(); });

        $('sk-wa').addEventListener('click', function () {
            var no = nomborWa(rec.tel);
            window.open('https://wa.me/' + no + '?text=' + encodeURIComponent(teksSemasa()), '_blank');
        });
        $('sk-share').addEventListener('click', function () {
            if (navigator.share) {
                navigator.share({ text: teksSemasa() }).catch(function (e) {
                    if (e && e.name !== 'AbortError') toast('Gagal kongsi. Cuba butang Salin.', 'error');
                });
            } else {
                salin(teksSemasa()).then(function (ok) {
                    toast(ok ? 'Mesej disalin. Tampal dalam aplikasi pilihan awak.' : 'Gagal salin mesej.', ok ? 'success' : 'error');
                });
            }
        });
        $('sk-salin').addEventListener('click', function () {
            salin(teksSemasa()).then(function (ok) {
                toast(ok ? 'Mesej disalin.' : 'Gagal salin mesej.', ok ? 'success' : 'error');
            });
        });
    }

    // ---------- Letak butang Kongsi pada rekod belum bayar ----------
    function pasang() {
        var c = $('kandungan-sewa');
        if (!c) return;
        var items = c.querySelectorAll('.list-item');
        for (var n = 0; n < items.length; n++) {
            var it = items[n];
            if (it.querySelector('.btn-kongsi-sewa')) continue;
            var del = it.querySelector('button[onclick*="padamSewa"]');
            if (!del) continue;
            var m = /padamSewa\(\s*'([^']+)'\s*\)/.exec(del.getAttribute('onclick') || '');
            if (!m) continue;
            var rec = senaraiSewa().filter(function (x) { return x.id === m[1]; })[0];
            if (!rec || !belumBayar(rec)) continue;

            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'btn-kongsi-sewa';
            btn.innerHTML = '📤 Kongsi';
            btn.style.cssText = 'background:#25D366;color:#fff;border:none;border-radius:6px;padding:6px 12px;font-size:12px;font-weight:bold;margin-top:8px;margin-right:14px;cursor:pointer;font-family:inherit;';
            (function (r) {
                btn.addEventListener('click', function () { buka(r); });
            })(rec);
            del.parentNode.insertBefore(btn, del);
        }
    }

    var origPapar = window.paparSewa;
    if (typeof origPapar === 'function') {
        window.paparSewa = function () {
            var r = origPapar.apply(this, arguments);
            try { pasang(); } catch (e) { console.log('patch-sewa-kongsi:', e); }
            return r;
        };
    }

    var c = $('kandungan-sewa');
    if (c && window.MutationObserver) {
        new MutationObserver(function () {
            try { pasang(); } catch (e) { console.log('patch-sewa-kongsi:', e); }
        }).observe(c, { childList: true });
    }

    try { pasang(); } catch (e) { console.log('patch-sewa-kongsi:', e); }
})();
