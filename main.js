// MoPull Auto — lead form wiring (see README.md, internal only).
// Paste the Apps Script Web App URL below to start saving leads AND photos.
// Visitors never see where leads go: forms just show a thank-you message.
const SHEET_URL = 'https://script.google.com/macros/s/AKfycbw0EkSo_QzC0YukRPEQ_qjjhbGORjZ5sQx8ZbPqiGAQpzvWHnTk3waOLMTEaupHHu23bg/exec';

// Photos: at most 6 per form, compressed in the browser before sending.
const MAX_PHOTOS = 6;
const MAX_PHOTO_PX = 1200;   // longest side, pixels
const PHOTO_QUALITY = 0.8;   // JPEG quality
const MAX_TOTAL_BYTES = 9 * 1024 * 1024; // ~9 MB of base64 data per form

document.addEventListener('DOMContentLoaded', function () {
  // Installable web app: register the service worker + show an "Add to Home Screen" button when the phone offers it.
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
  var deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    var bar = document.createElement('div');
    bar.id = 'installBar';
    bar.innerHTML = '<span>Get the MoPull app on your phone — tap to install.</span> <button type="button" id="installBtn">Install App</button> <button type="button" id="installDismiss" aria-label="Dismiss">&times;</button>';
    bar.style.cssText = 'position:fixed;left:12px;right:12px;bottom:70px;z-index:999;background:#0a0f1e;color:#fff;border:1px solid #00e5ff;border-radius:12px;padding:12px 14px;display:flex;gap:10px;align-items:center;box-shadow:0 4px 20px rgba(0,0,0,.5);font-size:15px';
    document.body.appendChild(bar);
    document.getElementById('installBtn').addEventListener('click', function () {
      bar.remove();
      if (deferredPrompt) { deferredPrompt.prompt(); deferredPrompt = null; }
    });
    document.getElementById('installDismiss').addEventListener('click', function () { bar.remove(); });
  });
  // Working header menu button
  var btn = document.getElementById('menuBtn');
  var nav = document.getElementById('mainNav');
  if (btn && nav) {
    btn.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    nav.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function () { nav.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); });
    });
  }
  // Make -> Model dropdowns: picking a make fills the model list.
  var MODELS = {
    'Toyota': ['Camry', 'Corolla', 'RAV4', 'Highlander', 'Tacoma', 'Tundra', 'Other'],
    'Honda': ['Civic', 'Accord', 'CR-V', 'Pilot', 'Odyssey', 'Other'],
    'Ford': ['F-150', 'Explorer', 'Mustang', 'Escape', 'Focus', 'Other'],
    'Chevrolet': ['Silverado', 'Malibu', 'Equinox', 'Tahoe', 'Cruze', 'Other'],
    'Nissan': ['Altima', 'Rogue', 'Sentra', 'Pathfinder', 'Frontier', 'Other'],
    'BMW': ['3 Series', '5 Series', 'X3', 'X5', 'Other'],
    'Mercedes-Benz': ['C-Class', 'E-Class', 'GLC', 'GLE', 'Other'],
    'Audi': ['A3', 'A4', 'A6', 'Q5', 'Other'],
    'Hyundai': ['Elantra', 'Sonata', 'Tucson', 'Santa Fe', 'Other'],
    'Kia': ['Sorento', 'Sportage', 'Forte', 'Telluride', 'Other'],
    'Jeep': ['Wrangler', 'Cherokee', 'Grand Cherokee', 'Compass', 'Other'],
    'Other': ['Other']
  };
  document.querySelectorAll('select.make-select').forEach(function (makeSel) {
    var modelSel = document.getElementById(makeSel.dataset.model);
    var otherInput = makeSel.dataset.modelOther ? document.getElementById(makeSel.dataset.modelOther) : null;
    if (!modelSel) { return; }
    makeSel.addEventListener('change', function () {
      var models = MODELS[makeSel.value] || [];
      modelSel.innerHTML = '<option value="">Select model</option>' + models.map(function (m) { return '<option>' + m + '</option>'; }).join('');
      if (otherInput) { otherInput.classList.add('hidden'); otherInput.required = false; otherInput.value = ''; }
    });
    modelSel.addEventListener('change', function () {
      var isOther = modelSel.value === 'Other';
      if (otherInput) {
        otherInput.classList.toggle('hidden', !isOther);
        otherInput.required = isOther;
        if (!isOther) { otherInput.value = ''; }
      }
    });
  });

  // --- Photos: read a file, downscale/compress it, return base64 data ---
  function processPhoto(file) {
    return new Promise(function (resolve) {
      if (!file || !file.type || file.type.indexOf('image/') !== 0) {
        return resolve(null);
      }
      var reader = new FileReader();
      reader.onload = function () {
        var img = new Image();
        img.onload = function () {
          var w = img.width, h = img.height;
          var scale = Math.min(1, MAX_PHOTO_PX / Math.max(w, h));
          var cw = Math.max(1, Math.round(w * scale));
          var ch = Math.max(1, Math.round(h * scale));
          var canvas = document.createElement('canvas');
          canvas.width = cw; canvas.height = ch;
          canvas.getContext('2d').drawImage(img, 0, 0, cw, ch);
          // Always send JPEG — small, and Google Drive previews it fine.
          var dataUrl = canvas.toDataURL('image/jpeg', PHOTO_QUALITY);
          var baseName = (file.name || 'photo').replace(/\.[^.]+$/, '');
          resolve({
            filename: baseName + '.jpg',
            originalFilename: file.name || 'photo',
            mimeType: 'image/jpeg',
            data: dataUrl.split(',')[1] || ''
          });
        };
        img.onerror = function () { resolve(null); };
        img.src = reader.result;
      };
      reader.onerror = function () { resolve(null); };
      reader.readAsDataURL(file);
    });
  }

  // Forms: save the lead AND its photos to the sheet in the background
  // when wired up; otherwise just confirm — never mention the sheet
  // to the visitor.
  document.querySelectorAll('form.lead').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var msg = form.querySelector('.form-msg');
      var submitBtn = form.querySelector('button[type="submit"]');
      var originalBtnText = submitBtn ? submitBtn.textContent : '';
      function show(text, color) {
        if (msg) { msg.textContent = text; msg.style.color = color || '#00e5ff'; }
      }
      function done() {
        show('Thanks! We got your request and will call or text you back fast at 732-874-3443.');
        form.reset();
        if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = originalBtnText; }
      }
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Sending…'; }

      // Collect every text field, normalised to the sheet's columns.
      var fd = new FormData(form);
      var data = {
        type: form.dataset.type || 'General',
        submittedAt: new Date().toISOString(),
        name: '', phone: '', make: '', model: '', model_other: '',
        year: '', vehicle_type: '', part: '', description: '', message: '',
        condition: '', mileage: '', vin: '', title: '', title_status: '',
        pickup_address: '', pickup_zip: '', zip: '',
        dropoff_address: '', dropoff_zip: '',
        metal: '', weight: '', car: '',
        photo_filenames: '', photos: []
      };
      var files = [];
      fd.forEach(function (v, k) {
        if (v && typeof v === 'object' && v.name !== undefined) {
          if (v.size > 0) { files.push(v); }
          return;
        }
        if (Object.prototype.hasOwnProperty.call(data, k)) { data[k] = v; }
        else { data[k] = v; } // keep any extra field too
      });
      // 'title' and 'title_status' are the same field on the car form.
      if (data.title && !data.title_status) { data.title_status = data.title; }
      if (data.zip && !data.pickup_zip) { data.pickup_zip = data.zip; }

      // Photos: compress (max 6, max ~1200px, JPEG 0.8), then send.
      var photoList = files.slice(0, MAX_PHOTOS);
      var skipped = files.length - photoList.length;
      Promise.all(photoList.map(processPhoto)).then(function (photos) {
        var good = photos.filter(function (p) { return p && p.data; });
        // Size guard: drop the largest photos first if the total is too big.
        var total = good.reduce(function (s, p) { return s + p.data.length; }, 0);
        while (total > MAX_TOTAL_BYTES && good.length > 1) {
          var biggest = good.reduce(function (a, b) { return a.data.length > b.data.length ? a : b; });
          good.splice(good.indexOf(biggest), 1);
          total = good.reduce(function (s, p) { return s + p.data.length; }, 0);
          skipped++;
        }
        data.photos = good;
        data.photo_filenames = good.map(function (p) { return p.originalFilename; }).join(', ');
        // ZIP fix: prefix ZIPs with an apostrophe so Google Sheets stores
        // them as text and keeps leading zeros (07102, not 7102). Sheets
        // treats a leading apostrophe as a text marker, so it is not shown
        // in the cell. The Apps Script receiver writes rows with
        // appendRow (USER_ENTERED), which would otherwise parse "07102"
        // as the number 7102.
        ['zip', 'pickup_zip', 'dropoff_zip'].forEach(function (k) {
          if (data[k]) { data[k] = "'" + String(data[k]); }
        });
        if (skipped > 0) {
          data.photo_filenames += (data.photo_filenames ? '; ' : '') + skipped + ' photo(s) skipped (too large / too many — max ' + MAX_PHOTOS + ' photos)';
        }
        if (!SHEET_URL || SHEET_URL === 'YOUR_APPS_SCRIPT_URL_HERE') { done(); return; }
        // text/plain avoids a CORS preflight; the Apps Script Web App
        // accepts the JSON body and saves the lead + photos.
        fetch(SHEET_URL, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(data)
        })
          .then(done)
          .catch(function () {
            show('Something went wrong sending the form. Please call or text 732-874-3443.', '#ff2d2d');
            if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = originalBtnText; }
          });
      });
    });
  });
  // Parts search filter (parts.html), also honours ?q=
  var q = document.getElementById('partSearch');
  if (q) {
    var params = new URLSearchParams(window.location.search);
    if (params.get('q')) { q.value = params.get('q'); }
    var filter = function () {
      var term = q.value.toLowerCase();
      document.querySelectorAll('#partsTable tbody tr').forEach(function (row) {
        row.style.display = row.textContent.toLowerCase().includes(term) ? '' : 'none';
      });
    };
    q.addEventListener('input', filter);
    filter();
  }
});
