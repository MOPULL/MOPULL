/* MoPull signup — mopull.com/signup.html (Dec 9 2026, Car).
   Readable master: ~/workspace/mopull-website-src/signup.js.
   Deployed copy: ~/workspace/mopull-website/signup.js (same file,
   readable — no minify step for this small file).
   Sends the signup request to the Apps Script backend as
   POST {type:'yardSignup', signup:{...}, docs:[dataURL, ...]}.
   NO password is ever asked for or sent: MoPull verifies the signup
   and emails the applicant their yard code (3 letters) and PIN.
   The backend logs the request in the "Signups" tab of the MoPull
   Invoices master sheet and emails sales@mopull.com. */
(function () {
  'use strict';
  var YARD_SYNC_URL = 'https://script.google.com/macros/s/AKfycbw0EkSo_QzC0YukRPEQ_qjjhbGORjZ5sQx8ZbPqiGAQpzvWHnTk3waOLMTEaupHHu23bg/exec';
  var MAX_FILE_MB = 5;
  var MAX_DOCS = 2;

  function $(id) { return document.getElementById(id); }

  function bizType() {
    var r = document.querySelector('input[name="bizType"]:checked');
    return r ? r.value : '';
  }
  function access() {
    var r = document.querySelector('input[name="access"]:checked');
    return r ? r.value : 'full';
  }

  /* Business type drives which fields show: private individuals sign
     up with a picture of their ID (no tax ID) and get auction-only
     access — they bid in the weekly auction and nothing else. Yards
     and businesses sign up with their tax ID and may upload
     business docs. */
  function applyType() {
    var t = bizType();
    var individual = (t === 'individual');
    $('suTaxIdWrap').classList.toggle('hidden', individual);
    $('suLicenseWrap').classList.toggle('hidden', !individual);
    $('suDocsWrap').classList.toggle('hidden', individual);
    $('suBizNameLabel').textContent = individual ? 'Your full name' : 'Business name';
    $('suBizName').placeholder = individual ? 'Your full name' : 'Your business name';
    $('suTaxId').required = !individual;
    $('suLicense').required = individual;
    /* Individuals are auction-only, always: force the access radio
       to auction and lock the full-access option out. */
    var fullRadio = document.querySelector('input[name="access"][value="full"]');
    var auctionRadio = document.querySelector('input[name="access"][value="auction"]');
    if (individual) {
      if (auctionRadio) auctionRadio.checked = true;
      if (fullRadio) fullRadio.disabled = true;
    } else if (fullRadio) {
      fullRadio.disabled = false;
    }
  }

  function readFileAsDataURL(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(new Error('Could not read ' + file.name)); };
      reader.readAsDataURL(file);
    });
  }

  function checkFiles(files, allowPdf, label) {
    if (!files || !files.length) return null;
    if (files.length > MAX_DOCS) return 'Please attach at most ' + MAX_DOCS + ' files for ' + label + '.';
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      var okType = /^image\//.test(f.type) || (allowPdf && f.type === 'application/pdf');
      if (!okType) return label + ': only photos' + (allowPdf ? ' or PDF files' : '') + ' please.';
      if (f.size > MAX_FILE_MB * 1024 * 1024) return label + ': "' + f.name + '" is over ' + MAX_FILE_MB + ' MB — please use a smaller photo.';
    }
    return null;
  }

  function init() {
    var form = $('signupForm');
    if (!form) return;
    var msg = $('signupMsg');
    var submitBtn = form.querySelector('button[type="submit"]');
    var originalBtnText = submitBtn ? submitBtn.textContent : '';

    document.querySelectorAll('input[name="bizType"]').forEach(function (r) {
      r.addEventListener('change', applyType);
    });
    applyType();

    function show(text, color) {
      if (msg) { msg.textContent = text; msg.style.color = color || '#c2410c'; }
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      show('');
      var t = bizType();
      if (!t) { show('Please pick your type of business.'); return; }
      var email = $('suEmail').value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { show('Please give a valid email — that is where MoPull sends your yard code and PIN.'); return; }
      if (t !== 'individual' && !$('suTaxId').value.trim()) { show('Please give your tax ID (EIN).'); return; }
      var licenseFiles = $('suLicense').files;
      var docFiles = $('suDocs').files;
      if (t === 'individual' && (!licenseFiles || !licenseFiles.length)) {
        show('Please attach a picture of your ID.'); return;
      }
      var err = checkFiles(licenseFiles, false, 'Picture of your ID')
        || checkFiles(docFiles, true, 'Business documents');
      if (err) { show(err); return; }

      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Sending…'; }
      var files = [];
      for (var i = 0; i < licenseFiles.length; i++) files.push(licenseFiles[i]);
      for (var j = 0; j < docFiles.length; j++) files.push(docFiles[j]);
      Promise.all(files.map(readFileAsDataURL)).then(function (docs) {
        var body = {
          type: 'yardSignup',
          signup: {
            name: $('suName').value.trim(),
            email: email,
            phone: $('suPhone').value.trim(),
            bizType: t,
            /* Individuals are always auction-only, even if the radio
               was somehow left on full (applyType forces it, this is
               the belt-and-braces copy). */
            access: (t === 'individual') ? 'auction' : access(),
            bizName: $('suBizName').value.trim(),
            address: $('suAddress').value.trim(),
            city: $('suCity').value.trim(),
            state: $('suState').value.trim().toUpperCase(),
            zip: $('suZip').value.trim(),
            taxId: $('suTaxId').value.trim()
          },
          docs: docs
        };
        return fetch(YARD_SYNC_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(body)
        });
      }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).then(function (res) {
        if (!res || !res.ok) throw new Error((res && res.error) || 'Signup was not accepted.');
        show(form.dataset.successMsg || 'Thanks! We got your signup request.', '#16a34a');
        form.reset();
        applyType();
      }).catch(function (err) {
        show('Could not send your signup — check your connection and try again. (' + (err && err.message ? err.message : 'error') + ')');
      }).finally(function () {
        if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = originalBtnText; }
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
