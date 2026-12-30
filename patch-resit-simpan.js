// ==========================================================
// patch-resit-simpan.js  (v3)
// 1) Setiap kali tekan "Preview / Simpan" pada Resit, resit disimpan ke cloud.
// 2) Halaman baru "Senarai Resit" (Bos sahaja): cari, buka, edit, padam (boleh pulih), export CSV.
//
// Data disimpan di:  ladang_nz / data_kewangan / resit / {id}   (satu dokumen setiap resit)
// Perlu tambah satu blok dalam Firestore Rules (lihat arahan).
// Dimuat PALING AKHIR di index.html (selepas patch-resit-banyak.js).
// ==========================================================
(function () {
    'use strict';

    var $ = function (id) { return document.getElementById(id); };
    var esc = function (s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    };
    var toast = function (m, t) { if (typeof showToast === 'function') showToast(m, t); };
    var num = function (s) { return parseFloat(String(s == null ? '' : s).replace(/[^0-9.\-]/g, '')) || 0; };
    var rm = function (n) { return 'RM ' + (Number(n) || 0).toFixed(2); };
    var fmtQty = function (q) { return String(Math.round(Number(q) * 100) / 100); };
    var fmtTarikh = function (t) {
        var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t || '');
        return m ? m[3] + '/' + m[2] + '/' + m[1] : (t || '-');
    };
    var setVal = function (id, v) { var e = $(id); if (e) e.value = (v == null ? '' : v); };

    var senarai = [];                    // semua resit dari cloud
    var bos = false, sudahMula = false;
    var aktif = { mod: null, id: null }; // mod: 'edit' (dari senarai) atau 'sesi' (resit yang baru disimpan)
    var tunjukPadam = false;

    function koleksi() {
        return db.collection('ladang_nz').doc('data_kewangan').collection('resit');
    }
    function cari(id) {
        for (var i = 0; i < senarai.length; i++) if (senarai[i].id === id) return senarai[i];
        return null;
    }

    // ---------------------------------------------------------
    // 1. MENU + HALAMAN SENARAI RESIT
    // ---------------------------------------------------------
    var menu = document.createElement('li');
    menu.id = 'menu-senarai-resit';
    menu.setAttribute('onclick', "showPage('senarai-resit', this)");
    menu.textContent = '🗂️ Senarai Resit';
    menu.style.display = 'none';
    var resitLi = document.querySelector(".sidebar-menu li[onclick*=\"'resit'\"]");
    if (resitLi) resitLi.after(menu);
    else document.querySelector('.sidebar-menu').appendChild(menu);

    var page = document.createElement('div');
    page.id = 'page-senarai-resit';
    page.className = 'page';
    page.innerHTML =
        '<div class="card">' +
        '<div class="card-title">🗂️ Senarai Resit</div>' +
        '<div class="btn-group" style="margin-top:0; margin-bottom:12px;">' +
        '<button type="button" class="btn btn-green" id="sr-baru">➕ Resit Baru / Resit Lama</button>' +
        '<button type="button" class="btn btn-blue" id="sr-csv">📊 Export CSV</button>' +
        '</div>' +
        '<div class="form-group"><input type="text" id="sr-cari" class="form-control" placeholder="🔍 Cari nama, no. resit, item..."></div>' +
        '<div class="row">' +
        '<div class="form-group"><label>Bulan</label><input type="month" id="sr-bulan" class="form-control"></div>' +
        '<div class="form-group" style="display:flex; align-items:flex-end;"><button type="button" class="btn btn-yellow" id="sr-semua" style="width:100%;">Semua Bulan</button></div>' +
        '</div>' +
        '<p id="sr-ringkas" style="font-size:13px; color:#555; margin:5px 0 12px;"></p>' +
        '<div id="sr-senarai"></div>' +
        '<button type="button" id="sr-tong" style="margin-top:10px; border:none; background:none; color:#d32f2f; font-size:12px; cursor:pointer;"></button>' +
        '</div>';
    document.querySelector('.container').appendChild(page);

    // ---------------------------------------------------------
    // 2. BANNER "SEDANG EDIT" PADA BORANG RESIT
    // ---------------------------------------------------------
    var borangKad = document.querySelector('#page-resit .card');
    var banner = document.createElement('div');
    banner.id = 'res-edit-banner';
    banner.style.cssText = 'display:none; background:#fff3e0; border:1px dashed #f57c00; border-radius:8px; padding:10px; margin-bottom:12px; font-size:13px;';
    banner.innerHTML =
        '<div id="res-edit-teks" style="margin-bottom:8px;"></div>' +
        '<button type="button" id="res-edit-batal" class="btn btn-yellow" style="flex:none; padding:6px 12px; font-size:12px;">✖ Batal Edit</button>';
    if (borangKad) borangKad.insertBefore(banner, borangKad.children[1] || null);

    function tunjukBanner(r) {
        $('res-edit-teks').innerHTML = '✏️ Sedang mengedit resit <b>' + esc(r.no) + '</b> (' + esc(r.nama || '-') + '). Tekan Preview / Simpan untuk kemas kini resit ini.';
        banner.style.display = 'block';
    }
    function sembunyiBanner() { banner.style.display = 'none'; }

    // ---------------------------------------------------------
    // 3. NAVIGASI (tanpa buka menu sidebar secara tak sengaja)
    // ---------------------------------------------------------
    function pergi(id) {
        var sb = $('sidebar');
        var asalBuka = sb && sb.classList.contains('active');
        var el = document.querySelector(".sidebar-menu li[onclick*=\"'" + id + "'\"]");
        window.showPage(id, el || undefined);
        if (!asalBuka && sb && sb.classList.contains('active') && typeof toggleMenu === 'function') toggleMenu();
    }

    var showPageAsal = window.showPage;
    window.showPage = function (id) {
        var r = showPageAsal.apply(this, arguments);
        if (id === 'senarai-resit') {
            $('page-title').innerText = 'Senarai Resit';
            if (aktif.mod === 'sesi') aktif = { mod: null, id: null };
            render();
        }
        return r;
    };

    // ---------------------------------------------------------
    // 4. SIMPAN RESIT KE CLOUD (bila Preview / Simpan ditekan)
    // ---------------------------------------------------------
    function bacaPreview() {
        var pv = $('preview-resit');
        if (!pv) return null;
        var items = [];
        pv.querySelectorAll('.inv-table tbody tr').forEach(function (tr) {
            var td = tr.cells;
            if (!td || td.length < 4) return;
            var nama = td[0].textContent.trim();
            var m = /^([\d.,]+)\s*(.*)$/.exec(td[1].textContent.trim());
            var qty = m ? num(m[1]) : 0;
            var unit = m ? m[2].trim() : '';
            if (!nama || qty <= 0) return;
            var nen = /^Nenas Gred\s+(\w)/i.exec(nama);
            items.push({
                nama: nama,
                jenis: nen ? 'Nenas Yankee' : nama,
                gred: nen ? nen[1].toUpperCase() : '',
                qty: qty,
                unit: unit || 'kg',
                harga: num(td[2].textContent),
                jumlah: num(td[3].textContent)
            });
        });
        var jumlah = 0;
        items.forEach(function (i) { jumlah += i.jumlah; });
        var rb = $('p-res-reject-box');
        var adaNenas = items.some(function (i) { return i.jenis === 'Nenas Yankee'; });
        var reject = null;
        if (adaNenas && rb && rb.style.display !== 'none') {
            reject = { a: num($('p-res-rej-a').textContent), b: num($('p-res-rej-b').textContent), c: num($('p-res-rej-c').textContent) };
        }
        var bersih = function (t) { t = (t || '').trim(); return t === '-' ? '' : t; };
        return {
            no: bersih($('p-res-no').textContent),
            tarikh: bersih($('p-res-tarikh').textContent),
            nama: bersih($('p-res-nama').textContent),
            tel: bersih(($('p-res-tel').textContent || '').replace(/^Tel:\s*/i, '')),
            cara: bersih($('p-res-cara').textContent),
            items: items,
            jumlah: Math.round(jumlah * 100) / 100,
            reject: reject
        };
    }

    function simpanDariPreview() {
        if (!bos || typeof currentUser === 'undefined' || !currentUser) return;
        var d = bacaPreview();
        if (!d || !d.items.length) { toast('Resit tiada item, tidak disimpan ke sistem.', 'error'); return; }

        var now = new Date().toISOString();
        var id = null;
        if (aktif.mod === 'edit' && aktif.id) {
            id = aktif.id;
        } else if (aktif.mod === 'sesi' && aktif.id) {
            var lama = cari(aktif.id);
            if (lama && lama.no === d.no && String(lama.nama || '').toLowerCase() === d.nama.toLowerCase()) id = aktif.id;
        }

        var ref = id ? koleksi().doc(id) : koleksi().doc();
        var rekod = {
            no: d.no, tarikh: d.tarikh, nama: d.nama, tel: d.tel, cara: d.cara,
            items: d.items, jumlah: d.jumlah, reject: d.reject,
            dikemaskini: now, dikemaskiniOleh: currentUser.email
        };
        if (!id) { rekod.dibuat = now; rekod.dibuatOleh = currentUser.email; rekod.dipadam = false; }

        var kembar = senarai.some(function (r) { return r.id !== ref.id && !r.dipadam && r.no === d.no; });
        aktif = { mod: aktif.mod === 'edit' ? 'edit' : 'sesi', id: ref.id };

        ref.set(rekod, { merge: true }).then(function () {
            toast(id ? 'Resit dikemas kini dalam sistem.' : 'Resit disimpan ke sistem.');
            if (kembar) toast('Amaran: No. resit ' + d.no + ' sama dengan resit lain.', 'error');
        }).catch(function (e) {
            console.error('Simpan resit:', e);
            toast('Gagal simpan resit: ' + (e && e.message ? e.message : e) + ' (semak Firestore Rules)', 'error');
        });
    }

    // ---- KUNCI NOMBOR RESIT: nombor yang awak taip MESTI dipakai ----
    // (ada patch lain yang cuba tukar ke nombor automatik seterusnya)
    var kunciNo = null, sedangPaksa = false;
    function pakaiNo() {
        if (!kunciNo || sedangPaksa) return;
        sedangPaksa = true;
        try {
            var p = $('p-res-no');
            if (p && p.textContent.trim() !== kunciNo) p.textContent = kunciNo;
            var i = $('res-no');
            if (i && i.value !== kunciNo) i.value = kunciNo;
        } finally { sedangPaksa = false; }
    }
    var snapNo = null, snapMasa = 0;
    function ambilSnap(e) {
        var b = e.target && e.target.closest ? e.target.closest('button') : null;
        if (!b || !/paparPreviewResit/.test(b.getAttribute('onclick') || '')) return;
        var inp = $('res-no');
        var v = inp ? inp.value.trim() : '';
        if (v) { snapNo = v; snapMasa = Date.now(); }
    }
    ['pointerdown', 'touchstart', 'mousedown'].forEach(function (t) {
        document.addEventListener(t, ambilSnap, { capture: true, passive: true });
    });
    var pNo = $('p-res-no');
    if (pNo && window.MutationObserver) {
        new MutationObserver(function () { pakaiNo(); })
            .observe(pNo, { childList: true, characterData: true, subtree: true });
    }
    var tutupAsal = window.tutupPreview;
    if (typeof tutupAsal === 'function') {
        window.tutupPreview = function (jenis) {
            if (jenis === 'resit') kunciNo = null;   // "Edit Balik" = buka kunci
            return tutupAsal.apply(this, arguments);
        };
    }

    var previewAsal = window.paparPreviewResit;
    if (typeof previewAsal === 'function') {
        window.paparPreviewResit = function () {
            var inp = $('res-no');
            var sekarang = (inp && inp.value.trim()) || null;
            // Guna nombor yang AWAK NAMPAK masa jari sentuh butang (snapshot pointerdown),
            // kerana patch lain mungkin tukar kotak nombor sebaik sahaja butang ditekan.
            kunciNo = (snapNo && Date.now() - snapMasa < 8000) ? snapNo : sekarang;
            snapNo = null;
            var r = previewAsal.apply(this, arguments);
            // patch-resit-banyak bina jadual secara async, jadi tunggu ia siap dulu
            return Promise.resolve(r).then(function (v) {
                pakaiNo();
                try { simpanDariPreview(); } catch (e) { console.error('patch-resit-simpan:', e); }
                return v;
            });
        };
    }

    // Lepas PDF siap dijana, resit dianggap selesai
    if (window.MutationObserver) {
        new MutationObserver(function (muts) {
            muts.forEach(function (m) {
                for (var k = 0; k < m.addedNodes.length; k++) {
                    var n = m.addedNodes[k];
                    if (n && n.id === 'pdf-panel') { aktif = { mod: null, id: null }; sembunyiBanner(); }
                }
            });
        }).observe(document.body, { childList: true });
    }

    // ---------------------------------------------------------
    // 5. SENARAI: tapis + paparan
    // ---------------------------------------------------------
    function tapis() {
        var q = (($('sr-cari') && $('sr-cari').value) || '').trim().toLowerCase();
        var b = ($('sr-bulan') && $('sr-bulan').value) || '';
        return senarai.filter(function (r) {
            if (!!r.dipadam !== tunjukPadam) return false;
            if (b && String(r.tarikh || '').slice(0, 7) !== b) return false;
            if (!q) return true;
            var hay = [r.no, r.nama, r.tel, r.cara, (r.items || []).map(function (i) { return i.nama; }).join(' ')].join(' ').toLowerCase();
            return hay.indexOf(q) > -1;
        }).sort(function (a, b2) {
            return String(b2.tarikh || '').localeCompare(String(a.tarikh || '')) ||
                String(b2.dibuat || '').localeCompare(String(a.dibuat || ''));
        });
    }

    function render() {
        var box = $('sr-senarai');
        if (!box) return;
        var data = tapis();
        var kira = {}, dipadamBil = 0;
        senarai.forEach(function (r) {
            if (r.dipadam) dipadamBil++;
            else kira[r.no] = (kira[r.no] || 0) + 1;
        });
        var jumlah = 0;
        box.innerHTML = data.length ? data.map(function (r) {
            jumlah += Number(r.jumlah) || 0;
            var ringkas = (r.items || []).map(function (i) {
                return esc(i.nama) + ' ' + fmtQty(i.qty) + ' ' + esc(i.unit);
            }).join(', ');
            var kembar = (!r.dipadam && kira[r.no] > 1)
                ? ' <span class="badge" style="background:#ffebee; color:#d32f2f;">No. sama</span>' : '';
            var btn = r.dipadam
                ? '<button type="button" class="btn btn-green" data-act="pulih" data-id="' + r.id + '" style="padding:8px; font-size:12px;">♻️ Pulihkan</button>' +
                  '<button type="button" class="btn btn-red" data-act="kekal" data-id="' + r.id + '" style="padding:8px; font-size:12px;">❌ Padam Kekal</button>'
                : '<button type="button" class="btn btn-blue" data-act="buka" data-id="' + r.id + '" style="padding:8px; font-size:12px;">👁️ Buka</button>' +
                  '<button type="button" class="btn btn-orange" data-act="edit" data-id="' + r.id + '" style="padding:8px; font-size:12px;">✏️ Edit</button>' +
                  '<button type="button" class="btn btn-red" data-act="padam" data-id="' + r.id + '" style="padding:8px; font-size:12px;">🗑️ Padam</button>';
            return '<div class="list-item" style="border-left-color:#1976d2;">' +
                '<h4><span>' + esc(r.no || '-') + kembar + '</span><span class="badge">' + rm(r.jumlah) + '</span></h4>' +
                '<p style="font-size:12px;">' + esc(fmtTarikh(r.tarikh)) + ' • <b>' + esc(r.nama || '-') + '</b>' +
                (r.tel ? ' • ' + esc(r.tel) : '') + ' • ' + esc(r.cara || '-') + '</p>' +
                '<p style="font-size:12px; color:#555; margin-top:3px;">' + ringkas + '</p>' +
                '<div class="btn-group" style="margin-top:8px;">' + btn + '</div></div>';
        }).join('') : '<p style="text-align:center; color:#999; font-size:14px;">Tiada resit.</p>';

        $('sr-ringkas').innerHTML = data.length + ' resit • Jumlah <b>' + rm(jumlah) + '</b>' + (tunjukPadam ? ' (resit dipadam)' : '');
        $('sr-tong').textContent = tunjukPadam ? '⬅️ Kembali ke senarai resit' : '🗑️ Tunjuk resit dipadam (' + dipadamBil + ')';
    }

    // ---------------------------------------------------------
    // 6. BUKA (preview), EDIT (muat ke borang)
    // ---------------------------------------------------------
    function isiPreview(r) {
        var teks = function (id, v) { var e = $(id); if (e) e.textContent = v; };
        teks('p-res-no', r.no || '');
        teks('p-res-tarikh', r.tarikh || '');
        teks('p-res-nama', r.nama || '-');
        teks('p-res-tel', 'Tel: ' + (r.tel || '-'));
        teks('p-res-cara', r.cara || '');

        var tbody = document.querySelector('#preview-resit .inv-table tbody');
        var baris = tbody.querySelectorAll('tr');
        for (var i = baris.length - 1; i > 0; i--) baris[i].parentNode.removeChild(baris[i]);
        var first = tbody.querySelector('tr');
        (r.items || []).forEach(function (it, idx) {
            var tr = first;
            if (idx > 0) {
                tr = first.cloneNode(true);
                tr.querySelectorAll('[id]').forEach(function (x) { x.removeAttribute('id'); });
                tbody.appendChild(tr);
            }
            tr.cells[0].textContent = it.nama;
            tr.cells[1].textContent = fmtQty(it.qty) + ' ' + it.unit;
            tr.cells[2].textContent = rm(it.harga);
            tr.cells[3].textContent = rm(it.jumlah);
        });
        teks('p-res-total', rm(r.jumlah));

        var rb = $('p-res-reject-box');
        if (rb) {
            var adaNenas = (r.items || []).some(function (i) { return i.jenis === 'Nenas Yankee'; });
            rb.style.display = adaNenas ? 'block' : 'none';
            if (adaNenas) {
                var rj = r.reject || { a: 0, b: 0, c: 0 };
                teks('p-res-rej-a', rj.a); teks('p-res-rej-b', rj.b); teks('p-res-rej-c', rj.c);
            }
        }
        var kad = document.querySelector('#page-resit .card');
        if (kad) kad.style.display = 'none';
        $('preview-resit').style.display = 'block';
    }

    function bukaResit(r) {
        aktif = { mod: null, id: null };
        sembunyiBanner();
        pergi('resit');
        kunciNo = r.no || null;
        isiPreview(r);
        window.scrollTo(0, 0);
    }

    function kosongSenaraiItem() {
        var b = document.querySelector('#res-item-list [data-kosong]');
        if (!b) return;
        var c = window.confirm;
        window.confirm = function () { return true; };
        try { b.click(); } finally { window.confirm = c; }
    }

    function editResit(r) {
        pergi('resit');   // navigasi DULU (patch lain reset tarikh bila halaman dibuka)
        if (typeof tutupPreview === 'function') tutupPreview('resit');
        kosongSenaraiItem();
        setVal('res-no', r.no); setVal('res-tarikh', r.tarikh);
        setVal('res-nama', r.nama); setVal('res-tel', r.tel);
        var cara = $('res-cara');
        if (cara && r.cara) {
            if (![].some.call(cara.options, function (o) { return o.value === r.cara; })) cara.add(new Option(r.cara, r.cara));
            cara.value = r.cara;
        }
        var sel = $('res-jenis-tanaman');
        (r.items || []).forEach(function (it) {
            var jenis = it.jenis || it.nama;
            if (sel && ![].some.call(sel.options, function (o) { return o.value === jenis; })) sel.add(new Option(jenis, jenis));
            if (sel) sel.value = jenis;
            if (typeof tukarResitTanaman === 'function') tukarResitTanaman();
            if (jenis === 'Nenas Yankee') { setVal('res-gred', it.gred || 'A'); setVal('res-biji', it.qty); }
            else { setVal('res-kg', it.qty); }
            setVal('res-harga', it.harga);
            if (typeof kiraResit === 'function') kiraResit();
            var tambah = $('res-tambah-item');
            if (tambah) tambah.click();
        });
        var rj = r.reject || { a: 0, b: 0, c: 0 };
        setVal('res-reject-a', rj.a); setVal('res-reject-b', rj.b); setVal('res-reject-c', rj.c);
        aktif = { mod: 'edit', id: r.id };
        tunjukBanner(r);
        // kalau patch lain cuba isi nombor automatik kemudian, letak semula nombor asal resit ini
        [500, 1500].forEach(function (ms) {
            setTimeout(function () { if (aktif.mod === 'edit' && aktif.id === r.id) setVal('res-no', r.no); }, ms);
        });
        window.scrollTo(0, 0);
    }

    // ---------------------------------------------------------
    // 7. BUTANG-BUTANG
    // ---------------------------------------------------------
    $('sr-senarai').addEventListener('click', function (e) {
        var b = e.target.closest('button[data-act]');
        if (!b) return;
        var r = cari(b.getAttribute('data-id'));
        if (!r) return;
        var act = b.getAttribute('data-act');
        var rujuk = koleksi().doc(r.id);
        var gagal = function (er) { console.error(er); toast('Gagal: ' + (er && er.message ? er.message : er), 'error'); };
        if (act === 'buka') bukaResit(r);
        else if (act === 'edit') editResit(r);
        else if (act === 'padam') {
            if (confirm('Padam resit ' + (r.no || '') + ' (' + (r.nama || '-') + ')?\nResit boleh dipulihkan semula dari "Tunjuk resit dipadam".')) {
                rujuk.set({ dipadam: true, dipadamPada: new Date().toISOString(), dipadamOleh: currentUser.email }, { merge: true })
                    .then(function () { toast('Resit dipadam (boleh dipulihkan).'); }).catch(gagal);
            }
        } else if (act === 'pulih') {
            rujuk.set({ dipadam: false }, { merge: true }).then(function () { toast('Resit dipulihkan.'); }).catch(gagal);
        } else if (act === 'kekal') {
            if (confirm('PADAM KEKAL resit ' + (r.no || '') + '? Ini tidak boleh dibatalkan.')) {
                rujuk.delete().then(function () { toast('Resit dipadam kekal.'); }).catch(gagal);
            }
        }
    });

    $('sr-cari').addEventListener('input', render);
    $('sr-bulan').addEventListener('change', render);
    $('sr-semua').addEventListener('click', function () { $('sr-bulan').value = ''; render(); });
    $('sr-tong').addEventListener('click', function () { tunjukPadam = !tunjukPadam; render(); });
    $('sr-baru').addEventListener('click', function () {
        aktif = { mod: null, id: null };
        sembunyiBanner();
        pergi('resit');
        if (typeof tutupPreview === 'function') tutupPreview('resit');
    });
    $('res-edit-batal').addEventListener('click', function () {
        aktif = { mod: null, id: null };
        sembunyiBanner();
        kosongSenaraiItem();
        ['res-nama', 'res-tel'].forEach(function (id) { setVal(id, ''); });
        toast('Mod edit dibatalkan.');
    });

    $('sr-csv').addEventListener('click', function () {
        var data = tapis();
        if (!data.length) return toast('Tiada resit untuk dieksport.', 'error');
        var q = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
        var csv = '\uFEFFNo Resit,Tarikh,Nama,Telefon,Cara Bayaran,Item,Jumlah (RM)\r\n';
        data.forEach(function (r) {
            var item = (r.items || []).map(function (i) { return i.nama + ' ' + fmtQty(i.qty) + ' ' + i.unit + ' @' + Number(i.harga).toFixed(2); }).join('; ');
            csv += [q(r.no), q(r.tarikh), q(r.nama), q(r.tel), q(r.cara), q(item), (Number(r.jumlah) || 0).toFixed(2)].join(',') + '\r\n';
        });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
        a.download = 'Senarai_Resit_NZ.csv';
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        toast('Fail senarai resit dimuat turun.');
    });

    // ---------------------------------------------------------
    // 8. MULA BILA BOS LOGIN
    // ---------------------------------------------------------
    function adalahBos() {
        var li = document.querySelector(".sidebar-menu li[onclick*=\"'resit'\"]");
        return !!li && getComputedStyle(li).display !== 'none';
    }
    function mulaListener() {
        if (sudahMula) return;
        sudahMula = true;
        koleksi().onSnapshot(function (snap) {
            senarai = [];
            snap.forEach(function (d) { var x = d.data(); x.id = d.id; senarai.push(x); });
            render();
        }, function (e) {
            console.error('Senarai resit:', e);
            toast('Senarai resit tidak dapat dibaca. Semak Firestore Rules.', 'error');
        });
    }
    function semakBos(cubaan) {
        bos = adalahBos();
        if (bos) { menu.style.display = ''; mulaListener(); }
        else if (cubaan < 3) setTimeout(function () { semakBos(cubaan + 1); }, 1500);
    }
    firebase.auth().onAuthStateChanged(function (u) {
        if (!u) { bos = false; return; }
        setTimeout(function () { semakBos(1); }, 800);
    });
})();
