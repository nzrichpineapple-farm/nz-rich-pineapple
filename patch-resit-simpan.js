// ==========================================================
// patch-resit-simpan.js  (v4)
// 1) Setiap kali tekan "Preview / Simpan" pada Resit, resit disimpan ke cloud.
// 2) Halaman baru "Senarai Resit" (Bos sahaja): cari, buka, edit, padam (boleh pulih), export CSV.
// 3) Susun ikut nombor NZ-R / tarikh, dan LAMPIR FAIL (PDF / gambar) resit lama.
//
// Data disimpan di:  ladang_nz / data_kewangan / resit / {id}   (satu dokumen setiap resit)
// Fail lampiran disimpan di:  ladang_nz / data_kewangan / resit_fail / {id}  (dipotong beberapa bahagian)
// Perlu kemas kini Firestore Rules (lihat arahan).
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
        '<button type="button" class="btn btn-orange" id="sr-fail">📎 Lampir Fail Resit Lama</button>' +
        '<button type="button" class="btn btn-blue" id="sr-csv">📊 Export CSV</button>' +
        '</div>' +
        '<div class="form-group"><input type="text" id="sr-cari" class="form-control" placeholder="🔍 Cari nama, no. resit, item..."></div>' +
        '<div class="form-group"><label>Susun mengikut</label><select id="sr-susun" class="form-control">' +
        '<option value="no-turun">Nombor resit (besar → kecil)</option>' +
        '<option value="no-naik">Nombor resit (kecil → besar)</option>' +
        '<option value="tarikh-turun">Tarikh (terbaru dulu)</option>' +
        '<option value="tarikh-naik">Tarikh (terlama dulu)</option>' +
        '</select></div>' +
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
        }).sort(pembanding(($('sr-susun') && $('sr-susun').value) || 'no-turun'));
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
        var gaya = 'padding:8px; font-size:12px; flex:1 1 40%;';
        box.innerHTML = data.length ? data.map(function (r) {
            jumlah += Number(r.jumlah) || 0;
            var adaItem = (r.items || []).length > 0;
            var nFail = (r.lampiran || []).length;
            var ringkas = adaItem
                ? (r.items || []).map(function (i) { return esc(i.nama) + ' ' + fmtQty(i.qty) + ' ' + esc(i.unit); }).join(', ')
                : '📎 Resit lama (fail lampiran)';
            var kembar = (!r.dipadam && kira[r.no] > 1)
                ? ' <span class="badge" style="background:#ffebee; color:#d32f2f;">No. sama</span>' : '';
            var lencana = nFail
                ? ' <span class="badge" style="background:#e3f2fd; color:#1976d2;">📎 ' + nFail + '</span>' : '';
            var B = function (kls, act, teks) {
                return '<button type="button" class="btn ' + kls + '" data-act="' + act + '" data-id="' + r.id + '" style="' + gaya + '">' + teks + '</button>';
            };
            var btn = r.dipadam
                ? B('btn-green', 'pulih', '♻️ Pulihkan') + B('btn-red', 'kekal', '❌ Padam Kekal')
                : (adaItem
                    ? B('btn-blue', 'buka', '👁️ Buka') + B('btn-orange', 'edit', '✏️ Edit') +
                      B('btn-green', 'fail', '📎 Fail (' + nFail + ')') + B('btn-red', 'padam', '🗑️ Padam')
                    : B('btn-green', 'fail', '📎 Fail (' + nFail + ')') + B('btn-orange', 'butiran', '✏️ Butiran') +
                      B('btn-red', 'padam', '🗑️ Padam'));
            return '<div class="list-item" style="border-left-color:#1976d2;">' +
                '<h4><span>' + esc(r.no || '-') + kembar + lencana + '</span><span class="badge">' + rm(r.jumlah) + '</span></h4>' +
                '<p style="font-size:12px;">' + esc(fmtTarikh(r.tarikh)) + ' • <b>' + esc(r.nama || '-') + '</b>' +
                (r.tel ? ' • ' + esc(r.tel) : '') + (r.cara ? ' • ' + esc(r.cara) : '') + '</p>' +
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
        else if (act === 'fail') panelLampiran(r);
        else if (act === 'butiran') panelButiran(r);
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
        var csv = '\uFEFFNo Resit,Tarikh,Nama,Telefon,Cara Bayaran,Item,Jumlah (RM),Bil. Fail\r\n';
        data.forEach(function (r) {
            var item = (r.items || []).map(function (i) { return i.nama + ' ' + fmtQty(i.qty) + ' ' + i.unit + ' @' + Number(i.harga).toFixed(2); }).join('; ');
            csv += [q(r.no), q(r.tarikh), q(r.nama), q(r.tel), q(r.cara), q(item), (Number(r.jumlah) || 0).toFixed(2), (r.lampiran || []).length].join(',') + '\r\n';
        });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
        a.download = 'Senarai_Resit_NZ.csv';
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        toast('Fail senarai resit dimuat turun.');
    });

    // ---------------------------------------------------------
    // 7b. SUSUNAN (nombor NZ-R / tarikh) + FUNGSI BANTUAN
    // ---------------------------------------------------------
    // <PURE-START>
    function pecahNo(no) {
        var s = String(no || '').toUpperCase().trim();
        var m = /^(.*?)(\d+)\s*$/.exec(s);
        return m ? { awal: m[1], n: parseInt(m[2], 10) } : { awal: s, n: -1 };
    }
    function pangkatNo(k) {
        if (k.n < 0) return 2;                       // tiada nombor: paling bawah
        return /^NZ-R-?$/.test(k.awal) ? 0 : 1;      // siri NZ-R dulu, siri lama selepasnya
    }
    function bandingNo(a, b, turun) {
        var ka = pecahNo(a.no), kb = pecahNo(b.no);
        var pa = pangkatNo(ka), pb = pangkatNo(kb);
        if (pa !== pb) return pa - pb;
        if (ka.awal !== kb.awal) return ka.awal < kb.awal ? -1 : 1;
        if (ka.n !== kb.n) return turun ? kb.n - ka.n : ka.n - kb.n;
        return String(b.tarikh || '').localeCompare(String(a.tarikh || '')) ||
            String(b.dibuat || '').localeCompare(String(a.dibuat || ''));
    }
    function bandingTarikh(a, b, turun) {
        var c = String(a.tarikh || '').localeCompare(String(b.tarikh || ''));
        if (c) return turun ? -c : c;
        var ka = pecahNo(a.no), kb = pecahNo(b.no);
        return turun ? kb.n - ka.n : ka.n - kb.n;
    }
    function pembanding(mod) {
        if (mod === 'no-naik') return function (a, b) { return bandingNo(a, b, false); };
        if (mod === 'tarikh-turun') return function (a, b) { return bandingTarikh(a, b, true); };
        if (mod === 'tarikh-naik') return function (a, b) { return bandingTarikh(a, b, false); };
        return function (a, b) { return bandingNo(a, b, true); };
    }
    function nomborDariNama(nama) {
        var m = /NZ-[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*/i.exec(String(nama || ''));
        return m ? m[0].toUpperCase() : '';
    }
    function tarikhDariNama(nama) {
        var m = /(20\d{2})[-_.](\d{2})[-_.](\d{2})/.exec(String(nama || ''));
        return m ? m[1] + '-' + m[2] + '-' + m[3] : '';
    }
    function potong(s, n) {
        var o = [];
        for (var i = 0; i < s.length; i += n) o.push(s.slice(i, i + n));
        return o;
    }
    function fmtSaiz(b) {
        b = Number(b) || 0;
        return b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
    }
    // <PURE-END>

    (function () {   // pulihkan pilihan susunan terakhir
        var sel = $('sr-susun'), simpan = null;
        try { simpan = localStorage.getItem('nz_sr_susun'); } catch (e) {}
        if (sel && simpan && [].some.call(sel.options, function (o) { return o.value === simpan; })) sel.value = simpan;
        if (sel) sel.addEventListener('change', function () {
            try { localStorage.setItem('nz_sr_susun', sel.value); } catch (e) {}
            render();
        });
    })();

    // ---------------------------------------------------------
    // 7c. LAMPIRAN FAIL (PDF / gambar) -- disimpan dalam Firestore (percuma)
    // ---------------------------------------------------------
    var FAIL_MAKS = 3 * 1024 * 1024;     // maksimum 3 MB satu fail (gambar dikecilkan automatik)
    var BAHAGIAN_SAIZ = 700000;          // aksara base64 setiap dokumen (< had 1 MB Firestore)
    var sibuk = false, urusId = null;
    var pad2 = function (n) { return (n < 10 ? '0' : '') + n; };
    function tarikhTempatan(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
    function failKoleksi() {
        return db.collection('ladang_nz').doc('data_kewangan').collection('resit_fail');
    }
    function cariNo(no) {
        var k = String(no || '').trim().toLowerCase();
        if (!k) return null;
        for (var i = 0; i < senarai.length; i++) {
            if (!senarai[i].dipadam && String(senarai[i].no || '').trim().toLowerCase() === k) return senarai[i];
        }
        return null;
    }
    function ralatMsg(e) { return (e && e.message) ? e.message : String(e); }

    function bacaBase64(file) {
        return new Promise(function (ok, gagal) {
            var fr = new FileReader();
            fr.onload = function () {
                var s = String(fr.result || ''), i = s.indexOf(',');
                ok(i > -1 ? s.slice(i + 1) : s);
            };
            fr.onerror = function () { gagal(new Error((file.name || 'Fail') + ': gagal dibaca.')); };
            fr.readAsDataURL(file);
        });
    }

    function kecilkanGambar(file) {
        return new Promise(function (ok, gagal) {
            var url = URL.createObjectURL(file);
            var img = new Image();
            img.onload = function () {
                try {
                    var cubaan = [[1800, 0.8], [1400, 0.7], [1000, 0.6]], hasil = null;
                    for (var i = 0; i < cubaan.length; i++) {
                        var skala = Math.min(1, cubaan[i][0] / Math.max(img.naturalWidth, img.naturalHeight));
                        var c = document.createElement('canvas');
                        c.width = Math.max(1, Math.round(img.naturalWidth * skala));
                        c.height = Math.max(1, Math.round(img.naturalHeight * skala));
                        var cx = c.getContext('2d');
                        cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height);
                        cx.drawImage(img, 0, 0, c.width, c.height);
                        var b64 = c.toDataURL('image/jpeg', cubaan[i][1]).split(',')[1];
                        hasil = { jenis: 'image/jpeg', b64: b64, saiz: Math.round(b64.length * 3 / 4) };
                        if (hasil.saiz <= FAIL_MAKS) break;
                    }
                    URL.revokeObjectURL(url);
                    if (hasil.saiz > FAIL_MAKS) gagal(new Error((file.name || 'Gambar') + ': terlalu besar.'));
                    else ok(hasil);
                } catch (e) { URL.revokeObjectURL(url); gagal(e); }
            };
            img.onerror = function () { URL.revokeObjectURL(url); gagal(new Error((file.name || 'Gambar') + ': gambar tidak dapat dibaca.')); };
            img.src = url;
        });
    }

    function sediakanFail(file) {
        var jenis = String(file.type || '').toLowerCase(), nama = file.name || 'fail';
        var pdf = jenis === 'application/pdf' || /\.pdf$/i.test(nama);
        var gambar = /^image\//.test(jenis) || /\.(jpe?g|png|webp|heic|heif)$/i.test(nama);
        if (pdf) {
            if (file.size > FAIL_MAKS) return Promise.reject(new Error(nama + ': PDF melebihi 3 MB. Kecilkan dahulu.'));
            return bacaBase64(file).then(function (b64) { return { nama: nama, jenis: 'application/pdf', b64: b64, saiz: file.size }; });
        }
        if (gambar) {
            return kecilkanGambar(file).then(function (g) { g.nama = nama.replace(/\.[^.]+$/, '') + '.jpg'; return g; });
        }
        return Promise.reject(new Error(nama + ': hanya PDF atau gambar dibenarkan.'));
    }

    function muatNaik(resitId, sedia) {
        var fid = failKoleksi().doc().id;
        var bahagian = potong(sedia.b64, BAHAGIAN_SAIZ);
        var batch = db.batch();
        bahagian.forEach(function (b, i) { batch.set(failKoleksi().doc(fid + '_' + i), { fid: fid, idx: i, data: b }); });
        var entry = { fid: fid, nama: sedia.nama, jenis: sedia.jenis, saiz: sedia.saiz, bahagian: bahagian.length, pada: new Date().toISOString() };
        return batch.commit().then(function () {
            return koleksi().doc(resitId).set({
                lampiran: firebase.firestore.FieldValue.arrayUnion(entry),
                dikemaskini: new Date().toISOString(), dikemaskiniOleh: currentUser.email
            }, { merge: true });
        }).then(function () { return entry; });
    }

    function padamFailCloud(resitId, entry) {
        var batch = db.batch();
        for (var i = 0; i < entry.bahagian; i++) batch.delete(failKoleksi().doc(entry.fid + '_' + i));
        return batch.commit().then(function () {
            return koleksi().doc(resitId).update({ lampiran: firebase.firestore.FieldValue.arrayRemove(entry) });
        });
    }

    function ambilBlob(entry) {
        var kerja = [];
        for (var i = 0; i < entry.bahagian; i++) kerja.push(failKoleksi().doc(entry.fid + '_' + i).get());
        return Promise.all(kerja).then(function (snaps) {
            var b64 = snaps.map(function (sn) {
                if (!sn.exists) throw new Error('Sebahagian fail tidak ditemui.');
                return sn.data().data;
            }).join('');
            var bin = atob(b64), arr = new Uint8Array(bin.length);
            for (var j = 0; j < bin.length; j++) arr[j] = bin.charCodeAt(j);
            return new Blob([arr], { type: entry.jenis });
        });
    }

    // ---------- Panel (lembaran bawah) ----------
    function overlay(id, html, z) {
        var lama = $(id); if (lama) lama.remove();
        var o = document.createElement('div');
        o.id = id;
        o.style.cssText = 'position:fixed; top:0; left:0; right:0; bottom:0; background:rgba(0,0,0,.55); z-index:' + (z || 100000) + '; display:flex; align-items:flex-end; justify-content:center;';
        o.innerHTML = '<div style="background:#fff; width:100%; max-width:520px; max-height:88vh; overflow-y:auto; border-radius:20px 20px 0 0; padding:18px;">' + html + '</div>';
        document.body.appendChild(o);
        return o;
    }
    var judulGaya = 'font-weight:700; color:#2e7d32; font-size:16px; word-break:break-all;';

    function bukaFail(f) {
        toast('Memuatkan fail...');
        ambilBlob(f).then(function (blob) {
            var url = URL.createObjectURL(blob);
            var gambar = /^image\//.test(f.jenis);
            var o = overlay('ov-papar',
                '<div style="' + judulGaya + '">' + esc(f.nama) + '</div>' +
                (gambar ? '<img src="' + url + '" alt="" style="width:100%; margin:10px 0; border-radius:8px; border:1px solid #ddd;">'
                        : '<p style="font-size:13px; color:#666; margin:10px 0;">Fail PDF sedia. Tekan Buka atau Kongsi.</p>') +
                '<button type="button" class="btn btn-green" id="fp-kongsi" style="width:100%; margin-bottom:8px;">📤 Kongsi / Simpan</button>' +
                '<button type="button" class="btn btn-blue" id="fp-buka" style="width:100%; margin-bottom:8px;">👁️ Buka</button>' +
                '<button type="button" class="btn btn-yellow" id="fp-tutup" style="width:100%;">Tutup</button>', 100002);
            var tutup = function () { o.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 60000); };
            $('fp-tutup').onclick = tutup;
            $('fp-buka').onclick = function () { window.open(url, '_blank'); };
            $('fp-kongsi').onclick = function () {
                var file = new File([blob], f.nama, { type: f.jenis });
                if (navigator.canShare && navigator.canShare({ files: [file] })) {
                    navigator.share({ files: [file], title: f.nama }).catch(function (e) { if (e && e.name !== 'AbortError') window.open(url, '_blank'); });
                } else { window.open(url, '_blank'); }
            };
        }).catch(function (e) { console.error(e); toast('Gagal buka fail: ' + ralatMsg(e), 'error'); });
    }

    // ---------- Urus lampiran satu resit ----------
    function tutupUrus() { urusId = null; var o = $('ov-urus'); if (o) o.remove(); }

    function panelLampiran(r) { urusId = r.id; segarPanelLampiran(true); }

    function segarPanelLampiran(paksa) {
        if (!urusId || (sibuk && !paksa)) return;
        var r = cari(urusId);
        if (!r) { tutupUrus(); return; }
        var fail = r.lampiran || [];
        var senaraiHtml = fail.length ? fail.map(function (f, i) {
            return '<div class="list-item" style="padding:10px; margin-bottom:8px;">' +
                '<div style="font-size:13px; word-break:break-all;"><b>' + esc(f.nama) + '</b></div>' +
                '<div style="font-size:11px; color:#777;">' + esc(fmtSaiz(f.saiz)) + '</div>' +
                '<div class="btn-group" style="margin-top:6px;">' +
                '<button type="button" class="btn btn-blue" data-fa="buka" data-i="' + i + '" style="padding:8px; font-size:12px;">👁️ Buka</button>' +
                '<button type="button" class="btn btn-red" data-fa="padam" data-i="' + i + '" style="padding:8px; font-size:12px;">🗑️ Padam</button>' +
                '</div></div>';
        }).join('') : '<p style="text-align:center; color:#999; font-size:13px;">Tiada fail lagi.</p>';

        var o = overlay('ov-urus',
            '<div style="' + judulGaya + '">📎 Lampiran: ' + esc(r.no || '-') + '</div>' +
            '<div style="font-size:12px; color:#666; margin:4px 0 12px;">' + esc(fmtTarikh(r.tarikh)) + ' • ' + esc(r.nama || '-') + '</div>' +
            senaraiHtml +
            '<input type="file" id="fa-input" accept="application/pdf,image/*" multiple style="display:none;">' +
            '<p id="fa-status" style="font-size:12px; color:#1976d2; margin:8px 0;"></p>' +
            '<button type="button" class="btn btn-green" id="fa-tambah" style="width:100%; margin-bottom:8px;">➕ Tambah Fail (PDF / Gambar)</button>' +
            '<button type="button" class="btn btn-yellow" id="fa-tutup" style="width:100%;">Tutup</button>');

        o.addEventListener('click', function (e) {
            if (e.target === o) { tutupUrus(); return; }
            var b = e.target.closest('button[data-fa]');
            if (!b) return;
            var f = (cari(urusId) && cari(urusId).lampiran || [])[parseInt(b.getAttribute('data-i'), 10)];
            if (!f) return;
            if (b.getAttribute('data-fa') === 'buka') bukaFail(f);
            else if (confirm('Padam fail ' + f.nama + '?')) {
                padamFailCloud(urusId, f).then(function () { toast('Fail dipadam.'); })
                    .catch(function (er) { console.error(er); toast('Gagal padam fail: ' + ralatMsg(er), 'error'); });
            }
        });
        $('fa-tutup').onclick = tutupUrus;
        $('fa-tambah').onclick = function () { $('fa-input').click(); };
        $('fa-input').onchange = function () {
            var pilih = Array.prototype.slice.call(this.files || []);
            this.value = '';
            if (pilih.length) lampirkan(r.id, pilih);
        };
    }

    function lampirkan(resitId, fails) {
        sibuk = true;
        var st = $('fa-status'), ok = 0;
        var p = Promise.resolve();
        fails.forEach(function (f, i) {
            p = p.then(function () {
                if (st) st.textContent = 'Memproses ' + (i + 1) + '/' + fails.length + ': ' + f.name + '...';
                return sediakanFail(f).then(function (sedia) {
                    if (st) st.textContent = 'Memuat naik ' + (i + 1) + '/' + fails.length + '...';
                    return muatNaik(resitId, sedia);
                }).then(function () { ok++; })
                  .catch(function (e) { console.error(e); toast(ralatMsg(e), 'error'); });
            });
        });
        return p.then(function () {
            sibuk = false;
            if (ok) toast(ok + ' fail dilampirkan.');
            segarPanelLampiran(true);
        });
    }

    // ---------- Lampir fail resit lama (banyak sekali gus) ----------
    function panelTambahFail() {
        var o = overlay('ov-tambah',
            '<div style="' + judulGaya + '">📎 Lampir Fail Resit Lama</div>' +
            '<p style="font-size:12px; color:#666; margin:6px 0 12px;">Pilih satu atau banyak fail (PDF / gambar). No. resit dan tarikh diisi automatik daripada nama fail / tarikh fail, dan boleh dibetulkan. Jika No. Resit sudah ada dalam senarai, fail dilampirkan pada resit itu.</p>' +
            '<input type="file" id="tf-input" accept="application/pdf,image/*" multiple style="display:none;">' +
            '<button type="button" class="btn btn-blue" id="tf-pilih" style="width:100%; margin-bottom:10px;">📂 Pilih Fail</button>' +
            '<div id="tf-baris"></div>' +
            '<p id="tf-status" style="font-size:12px; color:#1976d2; margin:8px 0;"></p>' +
            '<button type="button" class="btn btn-green" id="tf-simpan" style="width:100%; margin-bottom:8px; display:none;">💾 Simpan Semua</button>' +
            '<button type="button" class="btn btn-yellow" id="tf-tutup" style="width:100%;">Tutup</button>');
        var baris = [];   // { file, el }

        function semakWujud(div) {
            var st = div.querySelector('[data-f="status"]');
            var no = div.querySelector('[data-f="no"]').value;
            var ada = cariNo(no);
            st.textContent = ada ? '↪️ Dilampirkan pada resit sedia ada: ' + (ada.nama || '-') + ' (' + fmtTarikh(ada.tarikh) + ')'
                : (no.trim() ? '🆕 Resit baru akan dicipta' : '');
        }
        function tambahBaris(f) {
            var no = nomborDariNama(f.name);
            var tk = tarikhDariNama(f.name) || tarikhTempatan(new Date(f.lastModified || Date.now()));
            var div = document.createElement('div');
            div.className = 'list-item';
            div.style.cssText = 'padding:10px; margin-bottom:8px;';
            div.innerHTML =
                '<div style="font-size:12px; word-break:break-all; margin-bottom:6px;">📄 <b>' + esc(f.name) + '</b> (' + esc(fmtSaiz(f.size)) + ')</div>' +
                '<div class="row"><div class="form-group"><label>No. Resit</label><input type="text" class="form-control" data-f="no" value="' + esc(no) + '" placeholder="NZ-R-0010"></div>' +
                '<div class="form-group"><label>Tarikh</label><input type="date" class="form-control" data-f="tarikh" value="' + esc(tk) + '"></div></div>' +
                '<div class="row"><div class="form-group"><label>Nama (pilihan)</label><input type="text" class="form-control" data-f="nama"></div>' +
                '<div class="form-group"><label>Jumlah RM (pilihan)</label><input type="number" class="form-control" data-f="jumlah"></div></div>' +
                '<div data-f="status" style="font-size:12px; color:#1976d2;"></div>';
            $('tf-baris').appendChild(div);
            div.querySelector('[data-f="no"]').addEventListener('input', function () { semakWujud(div); });
            semakWujud(div);
            baris.push({ file: f, el: div, siap: false });
        }

        o.addEventListener('click', function (e) { if (e.target === o && !sibuk) o.remove(); });
        $('tf-tutup').onclick = function () { if (sibuk && !confirm('Muat naik sedang berjalan. Tutup juga?')) return; o.remove(); };
        $('tf-pilih').onclick = function () { $('tf-input').click(); };
        $('tf-input').onchange = function () {
            var pilih = Array.prototype.slice.call(this.files || []);
            this.value = '';
            if (!pilih.length) return;
            pilih.forEach(tambahBaris);
            $('tf-simpan').style.display = 'block';
        };

        $('tf-simpan').onclick = function () {
            var tunggu = baris.filter(function (b) { return !b.siap; });
            if (!tunggu.length) return;
            for (var i = 0; i < tunggu.length; i++) {
                var no = tunggu[i].el.querySelector('[data-f="no"]').value.trim();
                var tk = tunggu[i].el.querySelector('[data-f="tarikh"]').value;
                if (!no || !tk) { toast('Isi No. Resit dan Tarikh untuk setiap fail.', 'error'); return; }
            }
            sibuk = true;
            $('tf-simpan').disabled = true; $('tf-pilih').disabled = true;
            var baruMap = {}, ok = 0, gagalBil = 0, p = Promise.resolve();
            tunggu.forEach(function (b, idx) {
                p = p.then(function () {
                    var no = b.el.querySelector('[data-f="no"]').value.trim();
                    var tk = b.el.querySelector('[data-f="tarikh"]').value;
                    var nama = b.el.querySelector('[data-f="nama"]').value.trim();
                    var jml = num(b.el.querySelector('[data-f="jumlah"]').value);
                    var st = b.el.querySelector('[data-f="status"]');
                    $('tf-status').textContent = 'Memproses ' + (idx + 1) + '/' + tunggu.length + '...';
                    st.textContent = '⏳ Memproses...';
                    return sediakanFail(b.file).then(function (sedia) {
                        var kunci = no.toLowerCase();
                        var sedia_id = baruMap[kunci] || (cariNo(no) && cariNo(no).id);
                        if (sedia_id) return muatNaik(sedia_id, sedia);
                        var ref = koleksi().doc(), now = new Date().toISOString();
                        return ref.set({
                            no: no, tarikh: tk, nama: nama, tel: '', cara: '', items: [], jumlah: jml, reject: null,
                            sumber: 'lampiran', lampiran: [], dipadam: false,
                            dibuat: now, dibuatOleh: currentUser.email, dikemaskini: now, dikemaskiniOleh: currentUser.email
                        }).then(function () { baruMap[kunci] = ref.id; return muatNaik(ref.id, sedia); });
                    }).then(function () {
                        ok++; b.siap = true; st.textContent = '✅ Siap';
                    }).catch(function (e) {
                        gagalBil++; console.error(e); st.style.color = '#d32f2f'; st.textContent = '❌ ' + ralatMsg(e);
                    });
                });
            });
            p.then(function () {
                sibuk = false;
                $('tf-pilih').disabled = false; $('tf-simpan').disabled = false;
                $('tf-status').textContent = ok + ' fail berjaya' + (gagalBil ? ', ' + gagalBil + ' gagal (betulkan dan tekan Simpan Semua semula)' : '') + '.';
                toast(ok + ' fail resit dilampirkan' + (gagalBil ? ' (' + gagalBil + ' gagal)' : '') + '.', gagalBil ? 'error' : 'success');
                segarPanelLampiran(true);
            });
        };
    }

    // ---------- Edit butiran resit lama (tanpa item) ----------
    function panelButiran(r) {
        var o = overlay('ov-butiran',
            '<div style="' + judulGaya + '">✏️ Butiran Resit</div>' +
            '<div class="form-group" style="margin-top:12px;"><label>No. Resit</label><input type="text" id="bt-no" class="form-control" value="' + esc(r.no) + '"></div>' +
            '<div class="form-group"><label>Tarikh</label><input type="date" id="bt-tarikh" class="form-control" value="' + esc(r.tarikh) + '"></div>' +
            '<div class="form-group"><label>Nama</label><input type="text" id="bt-nama" class="form-control" value="' + esc(r.nama) + '"></div>' +
            '<div class="form-group"><label>Jumlah RM</label><input type="number" id="bt-jumlah" class="form-control" value="' + esc(r.jumlah || '') + '"></div>' +
            '<button type="button" class="btn btn-green" id="bt-simpan" style="width:100%; margin-bottom:8px;">💾 Simpan</button>' +
            '<button type="button" class="btn btn-yellow" id="bt-tutup" style="width:100%;">Batal</button>');
        $('bt-tutup').onclick = function () { o.remove(); };
        o.addEventListener('click', function (e) { if (e.target === o) o.remove(); });
        $('bt-simpan').onclick = function () {
            var no = $('bt-no').value.trim();
            if (!no) return toast('Isi No. Resit.', 'error');
            koleksi().doc(r.id).set({
                no: no, tarikh: $('bt-tarikh').value, nama: $('bt-nama').value.trim(), jumlah: num($('bt-jumlah').value),
                dikemaskini: new Date().toISOString(), dikemaskiniOleh: currentUser.email
            }, { merge: true }).then(function () { toast('Butiran dikemas kini.'); o.remove(); })
              .catch(function (e) { console.error(e); toast('Gagal simpan: ' + ralatMsg(e), 'error'); });
        };
    }

    $('sr-fail').addEventListener('click', panelTambahFail);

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
            segarPanelLampiran();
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
