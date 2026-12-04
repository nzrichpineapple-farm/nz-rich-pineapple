// ==========================================================
// patch-tanaman-baru.js  (v2)
// Tambah tanaman baru dalam SEMUA pilihan tanaman:
//   Ubi Kayu Putih, Ubi Kayu Kuning, Limau Nipis, Limau Purut
// Tempat yang dikemas kini:
//  - Rekod IN/OUT (Jenis Tanaman)  -> juga muncul dalam borang Edit Rekod
//  - Resit (Pilih Tanaman)
//  - Kalendar Tanaman (guna jadual SOP tanaman serupa)
//  - Jadual Baja
// Hanya ditambah jika belum ada, jadi selamat walaupun fail lain sudah tambah.
// "Ubi Kayu" biasa dibuang dari pilihan (diganti Putih/Kuning). Rekod lama yang
// sudah tulis "Ubi Kayu" tak berubah dan masih boleh diedit.
// Nak tambah tanaman lain nanti: tambah satu baris dalam senarai BARU di bawah.
// Dimuat paling akhir di index.html. Tak ubah kod asal.
// ==========================================================
(function () {
    'use strict';

    // n = nama, ikon = emoji di Resit, kump = kumpulan (letak selepas pilihan sama jenis),
    // bulan = teks di Kalendar, sop = jadual SOP Kalendar yang dipinjam
    var BARU = [
        { n: 'Ubi Kayu Putih',  ikon: '🍃', kump: /^Ubi Kayu/, bulan: '9 Bulan',  sop: 'Ubi Kayu' },
        { n: 'Ubi Kayu Kuning', ikon: '🍃', kump: /^Ubi Kayu/, bulan: '9 Bulan',  sop: 'Ubi Kayu' },
        { n: 'Limau Nipis',     ikon: '🍋', kump: /^Limau/,    bulan: '24 Bulan', sop: 'Limau Kasturi' },
        { n: 'Limau Purut',     ikon: '🍋', kump: /^Limau/,    bulan: '24 Bulan', sop: 'Limau Kasturi' }
    ];

    // Pilihan lama yang dibuang daripada senarai pilihan
    var BUANG = ['Ubi Kayu'];

    function $(id) { return document.getElementById(id); }
    function buang(sel) {
        if (!sel) return;
        BUANG.forEach(function (v) {
            for (var i = sel.options.length - 1; i >= 0; i--) {
                if (sel.options[i].value === v) sel.remove(i);
            }
        });
    }
    function ada(sel, val) {
        for (var i = 0; i < sel.options.length; i++) {
            if (sel.options[i].value === val) return true;
        }
        return false;
    }

    // Letak pilihan baru selepas pilihan sejenis yang terakhir
    function sisip(sel, val, label, kump) {
        if (!sel || ada(sel, val)) return;
        var o = document.createElement('option');
        o.value = val;
        o.textContent = label;
        var idx = -1;
        for (var i = 0; i < sel.options.length; i++) {
            if (kump.test(sel.options[i].value)) idx = i;
        }
        if (idx >= 0) sel.insertBefore(o, sel.options[idx + 1] || null);
        else sel.appendChild(o);
    }

    function pastikan() {
        BARU.forEach(function (t) {
            sisip($('r-tanaman'), t.n, t.n, t.kump);
            sisip($('res-jenis-tanaman'), t.n, t.ikon + ' ' + t.n + ' (kg)', t.kump);
            sisip($('kal-tanaman'), t.n, t.n + ' (' + t.bulan + ')', t.kump);
            sisip($('bj-tanaman'), t.n, t.n, t.kump);
            // Kalendar: pinjam jadual SOP tanaman serupa
            if (typeof sopTanaman !== 'undefined' && sopTanaman[t.sop] && !sopTanaman[t.n]) {
                sopTanaman[t.n] = sopTanaman[t.sop];
            }
        });
        // Buang "Ubi Kayu" biasa selepas Putih/Kuning ada
        ['r-tanaman', 'res-jenis-tanaman', 'kal-tanaman', 'bj-tanaman'].forEach(function (id) {
            buang($(id));
        });
    }

    pastikan();

    // Kalau mana-mana senarai dibina semula oleh fail lain, tambah semula
    if (window.MutationObserver) {
        ['r-tanaman', 'res-jenis-tanaman', 'kal-tanaman', 'bj-tanaman'].forEach(function (id) {
            var el = $(id);
            if (el) new MutationObserver(pastikan).observe(el, { childList: true });
        });
    }
})();
