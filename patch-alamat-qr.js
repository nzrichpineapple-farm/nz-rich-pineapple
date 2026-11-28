/* NZ Rich - patch alamat baru + pilihan QR pada Resit */
(function () {
  'use strict';

  /* ===== 1. Tambah "QR" pada Cara Bayaran (halaman Resit) ===== */
  function tambahQR() {
    const sel = document.getElementById('res-cara');
    if (!sel || [...sel.options].some(o => o.value === 'QR')) return;
    const qr = new Option('QR', 'QR');
    const tunai = [...sel.options].find(o => o.value === 'Tunai');
    if (tunai) tunai.after(qr); else sel.add(qr);
  }

  /* ===== 2. Tukar alamat (Resit + Invoice Jualan + Invoice Pengangkutan) ===== */
  const LAMA = /Taman Johan Setia,?/i;

  function tukarAlamat(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: n => {
        const p = n.parentNode && n.parentNode.nodeName;
        if (p === 'SCRIPT' || p === 'STYLE' || p === 'TEXTAREA') return NodeFilter.FILTER_REJECT;
        return LAMA.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    const senarai = [];
    while (walker.nextNode()) senarai.push(walker.currentNode);
    senarai.forEach(n => {
      const frag = document.createDocumentFragment();
      frag.append(
        document.createTextNode('NO 49, LORONG BALAI PENGHULU,'),
        document.createElement('br'),
        document.createTextNode('JOHAN SETIA,')
      );
      const sisa = n.nodeValue.replace(LAMA, '');
      if (sisa.trim()) frag.append(document.createTextNode(sisa));
      n.replaceWith(frag);
    });
  }

  function jalan() {
    tambahQR();
    tukarAlamat(document.body);
  }

  jalan();

  /* Jalan semula bila kandungan berubah (cth: preview dijana) */
  let tunggu = null;
  new MutationObserver(() => {
    clearTimeout(tunggu);
    tunggu = setTimeout(jalan, 150);
  }).observe(document.body, { childList: true, subtree: true });
})();
