/* MoPull service worker — caches the site shell so it opens fast and works offline-ish.
   CACHE v29 (Dec 7 2026): bumped for the 5-page cleanup (towing/scrap/body/cars/buy)
   CACHE v30 (Dec 7 2026): bumped for the Bread Auto (BRD) yard onboarding (yard.html/cars.html)
   CACHE v31 (Dec 7 2026): bumped for the staff-app publish (INT-009 test + INT-008 Malibu on cars.html)
   CACHE v32 (Dec 7 2026): bumped for the staff-app publish (all 21 listed staff-app cars on cars.html)
   CACHE v33 (Dec 7 2026): bumped for the staff-app republish (all 21 listed staff-app cars, QueueTest17 price fix $101)
   CACHE v34 (Dec 7 2026): bumped for the staff-app republish (20 listed staff-app cars; QueueTest06 TNE-002 deleted)
   CACHE v35 (Dec 8 2026): bumped for the Junk Car Pickup view on yard.html (5th button, junk-car cards, status/notes/cat-photo write-back, fee badges, unpaid-fee summary) + Code.gs yardJunkCars/updateJunkCar actions
   CACHE v36 (Dec 8 2026): bumped for the Junk Car Pickup redesign (Car): summary header (Unassigned / Scheduled / Picked Up / Total Due), compact one-line rows, detail popup with status/notes/cat-photo Save, Elijah date-format fix
   CACHE v37 (Dec 8 2026): bumped for the dashboard-note move (Car): the "You see only your yard's cars…" line moved from the top of the dashboard to the bottom, right before the footer
   CACHE v38 (Dec 8 2026): bumped for the Junk Car Pickup converter update (Car): two converter options ("No catalytic converter" / "Aftermarket catalytic converter") with camera button + photo gate, small WhatsApp video-call help button (📹 Call Mo → wa.me/17328743443) next to the camera button, option text + Cat photo link in NOTES so the Sheet matches the portal
   CACHE v39 (Dec 8 2026): bumped for the Junk Car Pickup deduction (Car): Deduction amount field next to the converter options, 50% of it is MoPull's share and goes into Total Due for picked-up cars; Total Due now follows the corrected picked-up-only rule (fee + 50% deduction, picked-up unpaid cars only)
   CACHE v40 (Dec 8 2026): bumped for the Junk Car Pickup refinements (Car): THREE converter options (No / Aftermarket / Original — Original is for a reference photo, photo optional for it, required for No/Aftermarket), each option with a picture button next to it; the Deduction is a GREEN button (💰 Deduction) that opens the amount field; the video-call button is now labeled "Live Chat" (wa.me/17328743443 — opens WhatsApp, tap the video icon to call)
   CACHE v41 (Dec 8 2026): bumped for the error-rate fix: flushYardQueue in yard.js now reads the server's {ok:false} reply instead of dropping a server-rejected op as delivered — transient busy/quota errors stay queued for the next flush, permanently rejected ops are dropped without blocking the queue
   CACHE v42 (Dec 8 2026): bumped for the Junk Car Pickup header filters + Total Due detail + Closed Out Pickups + invoices naming the car + received-order rule + landing-page button restructure (Sales Leads, Junk Car Pickup, Invoices, Inventory, Add Parts Cars, Add Clean Cars at the bottom); yard.js split into yard.js + yard-junk.js (deploy size cap)
   CACHE v43 (Dec 8 2026): bumped for the Unassigned header tab removal (Car): header now shows only Scheduled / Picked Up / Total Due — Unassigned count stays zero so the tab was useless; unscheduled cars still show in the full list
   CACHE v44 (Dec 8 2026): bumped for the header logo upgrade (Car): the text MOPULL.COM logo is now a crisp high-res image wordmark (mopull-logo-header.png, 1789px wide, same teal #0097b2 / red #e11d2e, subtle gradient polish) on all 11 pages; styles.css sizes it 30px desktop / 24px mobile
   CACHE v45 (Dec 8 2026): bumped for the Cancelled badge (Car): cancelled cars in the Junk Car Pickup list now show a grey "Cancelled" badge in the fee-badge spot (where others say Unpaid/Paid) — status-driven, so any car cancelled now or later gets it; Total Due and filter counts unchanged
   CACHE v46 (Dec 8 2026): bumped for the Cancelled badge corrections (Car): the badge is now a deeper RED (#991b1b), clearly different from Unpaid's bright red (#e11d2e); and cancelled cars automatically move to the BOTTOM of the Junk Car Pickup list (active leads up top in received order), newest CLOSED DATE first within the cancelled group, no-CLOSED-DATE last. Server yardJunkCars now also returns closedDate (col P) — workspace Code.gs only, rides with the planned V11 Apps Script deploy; until then the client falls back to putting no-date cancelled cars at the bottom of the group.
   CACHE v46 (Dec 8 2026): header logo size FIX (Car: it looked enlarged/worse): img width/height attributes are now the DISPLAY size (260x26) instead of the natural size (1789x179) so the logo cannot blow up if the stylesheet is stale/cached; CSS height back to exactly the old text size — 26px desktop / 22px mobile (was 30px/24px); max-width:260px safety cap added
  CACHE v47 (Dec 8 2026): bumped for the Sales Leads quoted price + deposit invoice button (Car): each parts lead now shows the price already quoted to the customer ("Quoted: $X" chip, parsed from the Leads NOTES "Quoted: $X." phrase — server V12 will also return it as a field); when a deposit was received, an "Invoice" button appears next to the lead and opens the generated invoice YARD-SAFE (no customer name/phone — blanked server-side with safe=1 in V12 and client-side until then). Server Code.gs changes (yardLeads quoted/invoice matching, updateLead quoted preservation, lookupInvoice safe=1) are workspace-only and ride in the V12 Apps Script redeploy; the website side works now via client-side fallbacks.
   admin login (code MOE) on the yard portal — yards can
   no longer delete a paid invoice or change a status; MoPull sees
   the master list and updates statuses from the same login screen.
   Pages are network-first now, so an update reaches visitors on
   their next visit instead of sitting behind the cache.
   CACHE v51 (Dec 8 2026): bumped for the Cars for Sale categories
   (Car): website filter (All / Clean Title / Salvage Title / Parts
   Only) on cars.html, title picker (Clean Title / Salvage Title /
   Parts Only) on the yard upload form, Clean Cars / Parts Cars split
   in Manage Yard Inventory, and the sheet split (Clean Cars tab +
   Parts Cars tab per yard; server Code.gs routes uploads by
   category — rides in the next Apps Script deploy).
   CACHE v52 (Dec 9 2026): bumped for the server-side PIN check
   (Car): yard PINs no longer live in the client yard.js at all —
   the typed PIN is verified on the server (?action=verifyPin) and
   kept only in memory for the session. yard.js + yard-junk.js are
   now deployed minified (readable masters in
   ~/workspace/mopull-website-src/).
   CACHE v55 (Dec 9 2026): bumped for the INT next-stock fix (Car):
   International's next stock corrected INT-008 -> INT-009
   (INT-008 already exists); yard.js seed updated to match the
   backend YARD_INFO (V14). v53/v54 were deployed bumps (AAA
   onboarding) not recorded here.
   CACHE v56 (Dec 9 2026): bumped for the yard portal batch (Car):
   Junk Car Pickup list sort (picked-up cars to the bottom above
   cancelled, active newest first), clickable stock number on Sales
   Leads opens the car's photos in the lightbox, "New note" badge
   (client-side only — server hasNewNote/markNoteSeen not yet live,
   so no badge shows until the backend lands).
   CACHE v58 (Dec 10 2026): bumped for the MoPull Auto app verification
   (Car): one quiet footer line on the homepage naming the MoPull Auto
   app ("an internal tool that helps us track our leads in Google
   Sheets") and a short "Our MoPull Auto app" section in the privacy
   policy. No other change — the pending login batch stays undeployed.
   CACHE v59 (Dec 10 2026): bumped for the MoPull Auto app verification
   follow-up: the "Our MoPull Auto app" privacy-policy section is now
   expanded to detail what the app accesses and what it does not do
   (Google asked for more detail on data collection and usage). No
   other change — the pending login batch stays undeployed.
   CACHE v60 (Dec 10 2026): bumped for the website + backend batch (Car):
   signup/login batch goes live (signup.html, signup.js, "Login" rename),
   Weekly Auction pages (auction.html, auction-car.html, auction.js),
   Cars for Sale split (cars-clean.html, cars-salvage.html), dealer /
   individual / admin portal gating, and the Junk Car Pickup sort
   headers + reschedule control.
   CACHE v61 (Dec 10 2026): bumped for the yard-portal fixes (Car —
   Abdullah): converter photo is now OPTIONAL and never blocks saving
   (camera + gallery upload both offered), Cancelled / Not picked up
   statuses apply on pick and sync, and the status change shows in
   the portal even while the sync is queued.
   CACHE v62 (Dec 10 2026): signup copy fix — individuals get auction
   bidding AND posting their own car for sale (was "auction-only");
   "Auction access" option description updated to match. No other change. */
const CACHE = 'mopull-v62';
const CORE = ['index.html','buy.html','parts.html','cars.html','cars-clean.html','cars-salvage.html','towing.html','body.html','scrap.html','contact.html','about.html','yard.html','signup.html','auction.html','auction-car.html','yard.js','yard-junk.js','signup.js','auction.js','privacy-policy.html','styles.css','main.js','manifest.webmanifest','icon-192.jpg','icon-512.jpg','mopull-logo-header.png','hero.jpg','int-001-1.jpg','int-002-1.jpg','int-003-1.jpg','int-004-1.jpg','int-006-1.jpg','int-007-1.jpg'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  // Page navigations: network first, so a redeploy shows up on the next visit;
  // fall back to the cache when offline.
  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(e.request).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      }).catch(() => caches.match(e.request).then((hit) => hit || caches.match('index.html')))
    );
    return;
  }
  e.respondWith(
    caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
      return res;
    }).catch(() => caches.match('index.html')))
  );
});
