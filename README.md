# MoPull Auto — mopull.com

A complete rebuild of mopull.com as separate HTML pages, ready to upload to
GitHub / Vercel. Do NOT deploy until the placeholders below are filled in.

## Files

- `index.html` — homepage (6 big buttons, in order: We Buy Cars, Auto Parts, Collision Repair, Cars For Sale, Local & Nationwide Auto Transportation, We Buy Scrap — last)
- `buy.html` — Sell Your Car form
- `parts.html` — searchable parts list + parts-request form
- `cars.html` — cars for sale (sample inventory — replace with real stock)
- `towing.html` — towing & transport + estimate form
- `body.html` — auto body & collision + estimate form
- `scrap.html` — Sell Us Your Scrap + scrap quote form (NEW)
- `contact.html` — contact details + contact form
- `about.html` — about the business + review placeholders
- `styles.css` — shared styles: screenshot look — glowing cyan MOPULL.COM header with a working menu button (no dead search/cart icons), full-bleed hero.jpg junkyard photo with a JUNKYARD OPEN 24/7 sign, red CALL NOW pill, big yellow/red WE BUY ANY CAR headline, glowing rounded button stack (red/cyan/yellow/cyan/red/orange), trust strip, fixed bottom nav (Home / Explore / Contact)
- `main.js` — shared form-to-Google-Sheets code
- `sitemap.xml`, `robots.txt`

## How to put it on GitHub / Vercel

1. Copy all files in this folder into the mopull.com GitHub repo,
   replacing the old `index.html` / `buy.html`.
2. Commit and push. Vercel deploys automatically from GitHub.
3. Check every page on https://mopull.com/ — no page should 404.

## How to connect the forms to your Google Lead Sheet (leads AND photos)

The forms are wired and ready, but they do NOT write to your real sheet yet.
`main.js` has one placeholder:

```js
const SHEET_URL = 'YOUR_APPS_SCRIPT_URL_HERE';
```

Your lead sheet for this website already exists: **"MoPull Website Leads"**
(spreadsheet ID `1xEPVR3mI2Rg6rymLP5WEte_FMNLEQRkrwypXohFM0aY`), tab
**"Sheet1"**, with headers
`DATE | TYPE | NAME | PHONE | EMAIL | ZIP | VEHICLE | MAKE | MODEL | YEAR | PART | PICKUP ZIP | DROPOFF ZIP | PHOTOS | NOTES | STATUS`
(no rows yet). The script below is written to that sheet exactly — it
writes by header name, so it fills those 16 columns, and puts "New" in
STATUS for every fresh lead. (There is also an older sheet called
"MOPULL - LEADS" with different headers — do NOT bind the script to
that one; "MoPull Website Leads" is the one the website forms feed.
A separate sheet called "CAR REC LEADS" is a parts-pricing sheet, not
a lead sheet.)

If you later want even more detail in the sheet, add these extra columns
to the right of STATUS in the same tab and the script will fill them too:
`MODEL_OTHER | VEHICLE_TYPE | DESCRIPTION | MESSAGE | CONDITION | MILEAGE | VIN | TITLE_STATUS | PICKUP_ADDRESS | DROPOFF_ADDRESS | METAL | WEIGHT | CAR | PHOTO_FILENAMES`

### Step 1 — Open the Apps Script
1. Open the **"MoPull Website Leads"** spreadsheet in Google Sheets
   (ID `1xEPVR3mI2Rg6rymLP5WEte_FMNLEQRkrwypXohFM0aY`).
2. Go to Extensions → Apps Script. The script below opens the sheet by
   that ID, so it works even if it is run standalone.

### Step 2 — Paste this code (copy-paste, whole block)

```js
// MoPull Auto — lead + photo receiver.
// Feeds the "MoPull Website Leads" spreadsheet, tab "Sheet1".
// Receives JSON from mopull.com forms, saves each photo to Google Drive,
// and appends one row to the sheet with Drive links to the photos.

const SHEET_ID = '1xEPVR3mI2Rg6rymLP5WEte_FMNLEQRkrwypXohFM0aY';
const SHEET_TAB = 'Sheet1';
const PHOTO_FOLDER = 'MoPull Lead Photos';

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);

    // --- Save photos to Google Drive ---
    const photoLinks = [];
    const photoNames = [];
    const photos = Array.isArray(data.photos) ? data.photos : [];
    if (photos.length) {
      let folder = null;
      const found = DriveApp.getFoldersByName(PHOTO_FOLDER);
      folder = found.hasNext() ? found.next() : DriveApp.createFolder(PHOTO_FOLDER);
      const stamp = (data.submittedAt || new Date().toISOString())
        .replace(/[:T]/g, '-').slice(0, 19);
      const who = [data.name, data.phone].filter(Boolean).join('_')
        .replace(/[^\w\-]+/g, '_').slice(0, 60) || 'lead';
      photos.forEach(function (p, i) {
        if (!p || !p.data) return;
        const blob = Utilities.newBlob(
          Utilities.base64Decode(p.data),
          p.mimeType || 'image/jpeg',
          stamp + '_' + (data.type || 'lead') + '_' + who + '_' + (i + 1) + '_' + (p.filename || 'photo.jpg')
        );
        const file = folder.createFile(blob);
        photoLinks.push(file.getUrl());
        photoNames.push(p.originalFilename || p.filename || 'photo.jpg');
      });
    }

    // --- Build the row, by header name (works with your sheet as-is) ---
    const vehicle = [data.year, data.make, data.model, data.model_other, data.vehicle_type]
      .filter(Boolean).join(' ');
    const notes = [data.description, data.message].filter(Boolean).join(' — ');
    const byHeader = {
      'DATE': data.submittedAt || new Date().toISOString(),
      'TYPE': data.type || '',
      'NAME': data.name || '',
      'PHONE': data.phone || '',
      'EMAIL': data.email || '',
      'ZIP': data.pickup_zip || data.zip || data.dropoff_zip || '',
      'VEHICLE': vehicle,
      'MAKE': data.make || '',
      'MODEL': data.model || '',
      'YEAR': data.year || '',
      'PART': data.part || data.metal || data.car || '',
      'PICKUP ZIP': data.pickup_zip || data.zip || '',
      'DROPOFF ZIP': data.dropoff_zip || '',
      'PHOTOS': photoLinks.join('\n'),
      'NOTES': notes,
      'STATUS': 'New',
      // Extra columns — filled only if you added them to the sheet:
      'MODEL_OTHER': data.model_other || '',
      'VEHICLE_TYPE': data.vehicle_type || '',
      'DESCRIPTION': data.description || '',
      'MESSAGE': data.message || '',
      'CONDITION': data.condition || '',
      'MILEAGE': data.mileage || '',
      'VIN': data.vin || '',
      'TITLE_STATUS': data.title_status || data.title || '',
      'PICKUP_ADDRESS': data.pickup_address || '',
      'DROPOFF_ADDRESS': data.dropoff_address || '',
      'METAL': data.metal || '',
      'WEIGHT': data.weight || '',
      'CAR': data.car || '',
      'PHOTO_FILENAMES': photoNames.join(', ')
    };

    const ss = SpreadsheetApp.openById(SHEET_ID);
    const sheet = ss.getSheetByName(SHEET_TAB) || ss.getSheets()[0];
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    const row = headers.map(function (h) { return byHeader[String(h).trim().toUpperCase()] || ''; });
    sheet.appendRow(row);

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, photosSaved: photoLinks.length, photoLinks: photoLinks }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
```

### Step 3 — Deploy as a Web App
1. In Apps Script: Deploy → New deployment → type: **Web app**.
2. Description: "MoPull leads + photos".
3. Execute as: **Me**. Who has access: **Anyone**.
4. Deploy, and copy the Web App URL (it ends in `/exec`).

### Step 4 — Paste the URL into the site
In `main.js`, replace `'YOUR_APPS_SCRIPT_URL_HERE'` with your Web App URL.
Commit and push — every form will then add a new row to the sheet, tagged
by `type`, and save its photos to Drive:
- **Car** — buy.html (Sell Your Car), with car photos
- **Parts** — parts.html, with a photo of the part needed
- **Body** — body.html (Collision), with damage photos
- **Cars** — cars.html (Ask About This Car enquiry)
- **Towing** — towing.html, with a photo of the car
- **Scrap** — scrap.html, with a photo of the scrap
- **Contact** — contact.html (message only, no photos)

### How the photos flow (what changed)
- Before, the forms only sent a photo **file name** — the picture itself
  never arrived. Now `main.js` reads each photo in the browser, shrinks
  it to max 1200px on the longest side as JPEG quality 0.8, and sends it
  as base64 `{filename, mimeType, data}` with the lead (max 6 photos per
  form; if the total would pass ~9 MB the largest photos are dropped
  first and the row notes how many were skipped).
- The Apps Script above saves each photo into a Google Drive folder
  called **"MoPull Lead Photos"** (created automatically the first time),
  named like `2026-12-04-20-30-00_Body_John_Smith_7328743443_1_damage.jpg`,
  and puts the Drive link(s) in the sheet's **PHOTOS** column, with the
  original file names in **PHOTO_FILENAMES** (if you added that column).
- The form note on each photo form tells visitors photos are sent with
  the form and shrunk automatically. They can still text photos to
  732-874-3443 as a backup.
- Limits to know: Apps Script web apps accept roughly 50 MB per request,
  but the site caps each form at ~9 MB of photos to stay fast on phones.
  Very large originals are compressed in the browser first, so a normal
  phone photo (3–5 MB) becomes roughly 150–400 KB.

### Step 5 — Test
1. Submit each form once on the live site (use your own phone number).
2. Check "MoPull Website Leads" → tab "Sheet1": one new row per form, with the
   PHOTOS column holding a Drive link when photos were attached, and STATUS "New".
3. Open the Drive folder "MoPull Lead Photos" and check the photo is there.
4. If a row is missing, check the Apps Script → Executions log for the
   error, and check the Web App URL in `main.js` matches the latest
   deployment (a new deployment creates a new URL — update `main.js`
   every time you redeploy).

### Verifying afterwards with Muse
Google Sheets and Google Drive are connected to Muse, so after the first
test submissions Muse can read back the "MoPull Website Leads" sheet and the
"MoPull Lead Photos" Drive folder to confirm rows and photos actually
arrived — just ask.

## Placeholders the owner must fill in

- **Street address:** the site says "Newark, NJ area" only. The old
  ZIP 07105 was a placeholder, not an address. Add a real street address
  (and map) when ready — update the footer in every page (it is the same
  block in each HTML file) and `contact.html`.
- **Cars for sale:** `cars.html` listings are samples. Replace with real
  cars, prices, mileage and condition — and add real photos.
- **Parts list:** `parts.html` has 22 common parts with starting prices.
  Confirm prices/availability and add real photos as stock changes.
- **Reviews:** `about.html` has clearly marked review placeholders.
  Add real reviews only, with the customer's permission.
- **Photos:** no real photos are in this build yet. Add yard / shop /
  car / part photos to the homepage, parts, cars and about pages.
- **Email:** no email address is listed anywhere (none was provided).
  Add one to the footer and `contact.html` if you want one shown.


## Theme

Futuristic junkyard: `hero.jpg` (drones over cars and parts, neon glow) is the background of the homepage hero and every page hero banner, referenced relatively so it works on GitHub/Vercel. Neon glow (cyan/red/yellow) on headings, buttons, cards and forms is in `styles.css`.

## Minified portal code (Dec 9 2026)
- `yard.js` and `yard-junk.js` are deployed MINIFIED (hard to read casually).
  Readable masters live in `~/workspace/mopull-website-src/` — edit THOSE,
  then re-minify into this folder before deploying:
  `npx terser yard.js --compress --mangle --comments false -o yard.js`
  (same for yard-junk.js). Keep the one-line banner at the top.
- No yard PINs anywhere in this folder's text files. PINs live ONLY in the
  Apps Script project (server-side) and are verified via ?action=verifyPin.
