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
        { n: 'Limau Purut',     ikon: '🍋', kump: /^Limau/,    bulan: '24 Bulan', sop: 'Limau Kasturi' },
        { n: 'Bendi',           ikon: '🌿', kump: /^Cili/,     bulan: '4 Bulan',  sop: 'Cili Bara' }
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

/* sop-bendi: SOP Kalendar Tanaman untuk Bendi (dibina ikut bentuk SOP Keledek sedia ada) */
(function () {
  'use strict';

  // [hari selepas tanam, nama tugasan, kata kunci tugasan sedia ada untuk tiru bentuk]
  var TUGAS = [
    [0,   'Tanam Benih Bendi',                    'tanam'],
    [7,   'Sulam Pokok Mati',                     ''],
    [14,  'Pembajaan 15-15-15 (kali 1)',          'baja'],
    [30,  'Pembajaan 15-15-15 (kali 2)',          'baja'],
    [45,  'Mula Tuai Bendi (tuai setiap 1-2 hari)', 'tuai|hasil'],
    [60,  'Pembajaan 12-12-17 (musim berbuah)',   'baja'],
    [90,  'Pembajaan 12-12-17 (kali 2)',          'baja'],
    [120, 'Semak Hasil, Teruskan atau Cabut Pokok', '']
  ];

  function pinjam() {
    if (!sopTanaman['Bendi'] || sopTanaman['Bendi'] === sopTanaman['Cili Bara'] || sopTanaman['Bendi'] === sopTanaman['Keledek']) {
      sopTanaman['Bendi'] = sopTanaman['Cili Bara'] || sopTanaman['Keledek'];
    }
  }

  function bina() {
    var tpl = sopTanaman['Keledek'];
    if (!Array.isArray(tpl) || !tpl.length) return false;
    var a0 = tpl[0];
    if (!a0 || typeof a0 !== 'object' || Array.isArray(a0)) return false;

    // kunci hari = kunci nombor yang nilai maksimumnya paling besar
    var kh = null, maxH = -1;
    Object.keys(a0).forEach(function (k) {
      if (typeof a0[k] !== 'number') return;
      var m = -1;
      tpl.forEach(function (it) { if (it && typeof it[k] === 'number' && it[k] > m) m = it[k]; });
      if (m > maxH) { maxH = m; kh = k; }
    });
    if (kh === null || maxH < 28) return false;   // bukan unit hari

    // kunci nama = kunci teks yang paling panjang
    var kn = null, pj = -1;
    Object.keys(a0).forEach(function (k) {
      if (typeof a0[k] === 'string' && a0[k].length > pj) { pj = a0[k].length; kn = k; }
    });
    if (kn === null) return false;

    var hasil = TUGAS.map(function (t) {
      var asal = a0;
      if (t[2]) {
        var re = new RegExp(t[2], 'i');
        for (var i = 0; i < tpl.length; i++) {
          if (tpl[i] && re.test(String(tpl[i][kn]))) { asal = tpl[i]; break; }
        }
      }
      var o = {};
      Object.keys(asal).forEach(function (k) { o[k] = asal[k]; });
      var awalan = (/^([^\x20-\x7E]+\s*)/.exec(String(asal[kn])) || ['', ''])[1];
      o[kn] = awalan + t[1];
      o[kh] = t[0];
      return o;
    });
    sopTanaman['Bendi'] = hasil;
    return true;
  }

  try {
    if (typeof sopTanaman === 'undefined') return;
    if (!bina()) pinjam();
  } catch (e) {
    try { pinjam(); } catch (e2) {}
  }
})();
