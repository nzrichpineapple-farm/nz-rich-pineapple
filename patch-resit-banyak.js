// ==========================================================
// patch-resit-banyak.js  (v1)
// Resit boleh ada BANYAK item (cth keledek + ubi kayu + limau kasturi)
// untuk pembeli yang sama dalam satu resit.
//
// Cara guna:
//  1. Isi satu tanaman (kuantiti + harga)
//  2. Tap "➕ Tambah Item Ini ke Resit"
//  3. Pilih tanaman seterusnya, ulang
//  4. Tap Preview / Simpan -> semua item masuk dalam satu resit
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
    function fmtQty(q) { return String(Math.round(q * 100) / 100); }

    var items = [];

    // ---------- Baca item yang sedang diisi dalam borang ----------
    function itemSemasa() {
        var jenisEl = $('res-jenis-tanaman');
        if (!jenisEl) return null;
        var jenis = jenisEl.value, nama = jenis, qty = 0, unit = 'kg';
        if (jenis === 'Nenas Yankee') {
            var g = $('res-gred');
            nama = 'Nenas Gred ' + (g ? g.value : 'A');
            qty = parseFloat($('res-biji') ? $('res-biji').value : 0) || 0;
            unit = 'biji';
        } else {
            qty = parseFloat($('res-kg') ? $('res-kg').value : 0) || 0;
            unit = 'kg';
        }
        var h = parseFloat($('res-harga') ? $('res-harga').value : 0) || 0;
        return { nama: nama, jenis: jenis, qty: qty, unit: unit, harga: h, jumlah: qty * h };
    }

    // ---------- Bina bahagian "Tambah Item" dalam borang ----------
    var jum = $('res-jumlah');
    if (jum && jum.parentNode && !$('res-item-box')) {
        var box = document.createElement('div');
        box.id = 'res-item-box';
        box.style.cssText = 'margin-bottom:15px;';
        box.innerHTML =
            '<button type="button" class="btn btn-blue" id="res-tambah-item" style="width:100%;">➕ Tambah Item Ini ke Resit</button>' +
            '<p style="font-size:12px; color:#666; margin-top:6px;">Siap isi satu tanaman, tap butang ini, kemudian pilih tanaman seterusnya.</p>' +
            '<div id="res-item-list" style="margin-top:10px;"></div>';
        jum.parentNode.parentNode.insertBefore(box, jum.parentNode.nextSibling);
    }

    function paparSenarai() {
        var b = $('res-item-list');
        if (!b) return;
        if (!items.length) { b.innerHTML = ''; return; }
        var tot = 0, h = '';
        items.forEach(function (it, i) {
            tot += it.jumlah;
            h += '<div class="list-item" style="padding:10px; margin-bottom:6px; display:flex; justify-content:space-between; align-items:center; gap:8px;">' +
                '<div><b>' + esc(it.nama) + '</b><br><span style="font-size:12px;">' +
                fmtQty(it.qty) + ' ' + esc(it.unit) + ' × RM ' + it.harga.toFixed(2) +
                ' = <b>RM ' + it.jumlah.toFixed(2) + '</b></span></div>' +
                '<button type="button" data-rm="' + i + '" style="color:red; border:none; background:none; font-size:18px; cursor:pointer;">❌</button></div>';
        });
        h += '<p style="text-align:right; font-weight:bold; color:var(--primary-green); margin:8px 0;">Jumlah Keseluruhan: RM ' + tot.toFixed(2) + '</p>' +
            '<button type="button" data-kosong="1" style="color:#d32f2f; border:none; background:none; font-size:12px; cursor:pointer;">🗑️ Kosongkan Senarai Item</button>';
        b.innerHTML = h;
    }

    var tambahBtn = $('res-tambah-item');
    if (tambahBtn) {
        tambahBtn.addEventListener('click', function () {
            var it = itemSemasa();
            if (!it) return;
            if (it.qty <= 0) return toast('Masukkan kuantiti item.', 'error');
            if (it.harga <= 0) return toast('Masukkan harga seunit.', 'error');
            items.push(it);
            paparSenarai();
            // Kosongkan borang item supaya boleh pilih tanaman seterusnya
            if ($('res-biji')) $('res-biji').value = '0';
            if ($('res-kg')) $('res-kg').value = '0';
            if ($('res-harga')) $('res-harga').value = '0';
            var kat = $('res-katalog-pilih');
            if (kat) kat.value = '';
            if (typeof kiraResit === 'function') kiraResit();
            toast('Item ditambah. Pilih tanaman seterusnya.');
        });
    }

    var senaraiEl = $('res-item-list');
    if (senaraiEl) {
        senaraiEl.addEventListener('click', function (e) {
            var b = e.target.closest('button');
            if (!b) return;
            if (b.getAttribute('data-kosong')) {
                if (!confirm('Kosongkan semua item dalam senarai?')) return;
                items = [];
                paparSenarai();
            } else if (b.hasAttribute('data-rm')) {
                var i = parseInt(b.getAttribute('data-rm'), 10);
                if (items[i]) { items.splice(i, 1); paparSenarai(); }
            }
        });
    }

    // ---------- Bina semula jadual resit bila Preview ----------
    function bina() {
        var tbody = document.querySelector('#preview-resit .inv-table tbody');
        if (!tbody) return;
        var rows = tbody.querySelectorAll('tr');
        for (var i = rows.length - 1; i > 0; i--) rows[i].parentNode.removeChild(rows[i]);

        if (!items.length) return; // tiada senarai: biar paparan asal

        var list = items.slice();
        var cur = itemSemasa();
        if (cur && cur.qty > 0 && cur.harga > 0) list.push(cur); // item yang belum sempat ditekan "Tambah"

        var first = tbody.querySelector('tr');
        if (!first) return;
        var total = 0;
        list.forEach(function (it, idx) {
            var tr = first;
            if (idx > 0) {
                tr = first.cloneNode(true);
                tr.querySelectorAll('[id]').forEach(function (x) { x.removeAttribute('id'); });
                tbody.appendChild(tr);
            }
            var td = tr.cells;
            td[0].textContent = it.nama;
            td[1].textContent = fmtQty(it.qty) + ' ' + it.unit;
            td[2].textContent = 'RM ' + it.harga.toFixed(2);
            td[3].textContent = 'RM ' + it.jumlah.toFixed(2);
            total += it.jumlah;
        });

        var gt = $('p-res-total');
        if (gt) gt.textContent = 'RM ' + total.toFixed(2);

        var hasNenas = list.some(function (it) { return it.jenis === 'Nenas Yankee'; });
        var rb = $('p-res-reject-box');
        if (rb) {
            rb.style.display = hasNenas ? 'block' : 'none';
            if (hasNenas) {
                [['p-res-rej-a', 'res-reject-a'], ['p-res-rej-b', 'res-reject-b'], ['p-res-rej-c', 'res-reject-c']].forEach(function (p) {
                    if ($(p[0]) && $(p[1])) $(p[0]).innerText = $(p[1]).value;
                });
            }
        }
    }

    var origPrev = window.paparPreviewResit;
    if (typeof origPrev === 'function') {
        window.paparPreviewResit = function () {
            var r = origPrev.apply(this, arguments);
            return Promise.resolve(r).then(function (v) {
                try { bina(); } catch (e) { console.log('patch-resit-banyak:', e); }
                return v;
            });
        };
    }

    // ---------- Kosongkan senarai selepas PDF siap dijana ----------
    if (window.MutationObserver) {
        new MutationObserver(function (muts) {
            muts.forEach(function (m) {
                for (var k = 0; k < m.addedNodes.length; k++) {
                    var n = m.addedNodes[k];
                    if (n && n.id === 'pdf-panel') {
                        var pr = $('preview-resit');
                        if (pr && pr.style.display !== 'none' && items.length) {
                            items = [];
                            paparSenarai();
                        }
                    }
                }
            });
        }).observe(document.body, { childList: true });
    }
})();
