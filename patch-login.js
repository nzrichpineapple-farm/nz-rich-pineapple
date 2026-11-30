// ==========================================================
// patch-login.js  (v1)
// Baiki masalah log masuk di papan kekunci telefon (Samsung dll):
// 1. Email dibuang ruang kosong & ditukar huruf kecil automatik
// 2. Kata laluan dibuang ruang kosong di hujung/depan (selalunya dari tampal)
// 3. Papan kekunci tak lagi tukar huruf pertama jadi besar
// 4. Mesej ralat dalam Bahasa Melayu + kod ralat untuk semakan
// 5. Butang dikunci semasa menyemak, supaya tak tertekan banyak kali
//    (banyak percubaan menyebabkan Firebase sekat peranti)
// Dimuat paling akhir di index.html. Tak ubah kod asal.
// ==========================================================
(function () {
    'use strict';

    function $(id) { return document.getElementById(id); }

    // ---- Tetapan medan input ----
    var emailEl = $('login-email');
    var passEl = $('login-password');
    if (emailEl) {
        emailEl.setAttribute('autocapitalize', 'none');
        emailEl.setAttribute('autocorrect', 'off');
        emailEl.setAttribute('autocomplete', 'username');
        emailEl.setAttribute('spellcheck', 'false');
        emailEl.setAttribute('inputmode', 'email');
    }
    if (passEl) {
        passEl.setAttribute('autocapitalize', 'none');
        passEl.setAttribute('autocorrect', 'off');
        passEl.setAttribute('autocomplete', 'current-password');
        passEl.setAttribute('spellcheck', 'false');
    }

    // ---- Terjemah ralat ----
    function terjemah(err) {
        var kod = (err && err.code) || '';
        var teks;
        switch (kod) {
            case 'auth/too-many-requests':
                teks = 'Terlalu banyak percubaan. Peranti ini disekat sementara oleh Firebase. Tunggu sekitar 30 minit, tukar rangkaian (Wi-Fi/data), kemudian cuba SEKALI sahaja.';
                break;
            case 'auth/invalid-credential':
            case 'auth/wrong-password':
            case 'auth/user-not-found':
            case 'auth/invalid-login-credentials':
                teks = 'Email atau kata laluan tidak betul. Semak ejaan dan huruf besar/kecil kata laluan.';
                break;
            case 'auth/invalid-email':
                teks = 'Format email tidak sah. Semak ejaan email.';
                break;
            case 'auth/user-disabled':
                teks = 'Akaun ini dilumpuhkan. Hubungi bos.';
                break;
            case 'auth/network-request-failed':
                teks = 'Tiada sambungan internet. Semak Wi-Fi atau data.';
                break;
            default:
                teks = 'Ralat: ' + ((err && err.message) || 'tidak diketahui');
        }
        return kod ? teks + ' (' + kod + ')' : teks;
    }

    // ---- Log masuk baharu ----
    var sedang = false;
    window.logMasuk = function () {
        if (sedang) return;
        var eEl = $('login-email'), pEl = $('login-password'), msg = $('login-msg');
        if (!eEl || !pEl || !msg) return;

        var email = (eEl.value || '').trim().toLowerCase();
        var pass = (pEl.value || '').trim();
        eEl.value = email;

        if (!email || !pass) {
            msg.innerText = 'Sila isi email dan kata laluan.';
            return;
        }

        var btn = document.querySelector('.auth-box button');
        sedang = true;
        if (btn) { btn.disabled = true; btn.style.opacity = '0.6'; }
        msg.innerText = 'Menyemak...';

        function siap() {
            sedang = false;
            if (btn) { btn.disabled = false; btn.style.opacity = ''; }
        }

        auth.signInWithEmailAndPassword(email, pass)
            .then(function () { msg.innerText = ''; siap(); })
            .catch(function (error) { msg.innerText = terjemah(error); siap(); });
    };
})();
