/* MoPull Weekly Auction — mopull.com/auction.html + yard.html portal view.
   Readable master: ~/workspace/mopull-website-src/auction.js.
   Deployed copy: ~/workspace/mopull-website/auction.js (same file,
   readable — no minify step for this small file).
   BACKEND CONTRACT (Dec 10 2026 batch):
   GET ?action=getAuction&code=X&pin=Y -> {ok, auction:[{stock, year,
   make, model, reserve (number or null), noReserve (bool),
   topBid (number or null), bidCount, endsAt, sellerZip, sellerCode,
   photos:[...]}]}
   POST {type:'yardSync', action:'placeBid', code, pin, stock, amount}
   -> {ok, topBid} or {ok:false, error}
   closeAuction is admin-triggered on the backend; the website never
   calls it. Until the backend is pasted these calls fail — the page
   shows a graceful "auction opens soon / try again" state, never a
   blank page or a crash.
   Bidding is open to EVERY approved login (yard, dealer, individual,
   admin). On the public pages a bidder logs in with their 3-letter
   code + PIN (verified via ?action=verifyPin, PIN kept only in
   memory); inside the yard portal the login session is reused. */
(function () {
  'use strict';
  var YARD_SYNC_URL = 'https://script.google.com/macros/s/AKfycbw0EkSo_QzC0YukRPEQ_qjjhbGORjZ5sQx8ZbPqiGAQpzvWHnTk3waOLMTEaupHHu23bg/exec';
  var AUTH = { code: null, pin: null };

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function money(n) {
    if (n === null || n === undefined || n === '') return null;
    var v = Number(n);
    if (isNaN(v)) return null;
    return '$' + (Math.round(v) === v ? String(Math.round(v)) : v.toFixed(2));
  }
  /* Portal session (yard.html loads yard.js first): reuse the login
     the yard/dealer/individual/admin already did — same page, same
     memory, so the PIN is available without asking again. */
  function portalAuth() {
    try {
      if (typeof CURRENT_YARD !== 'undefined' && CURRENT_YARD && typeof yardPin === 'function' && yardPin()) {
        return { code: CURRENT_YARD, pin: yardPin() };
      }
    } catch (e) { /* not in the portal — fall through */ }
    return null;
  }
  function auth() { return AUTH.code && AUTH.pin ? AUTH : portalAuth(); }

  function fetchAuction() {
    var a = auth();
    var url = YARD_SYNC_URL + '?action=getAuction';
    if (a) url += '&code=' + encodeURIComponent(a.code) + '&pin=' + encodeURIComponent(a.pin);
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (data) {
      if (!data || data.ok === false) throw new Error((data && data.error) || 'server error');
      return Array.isArray(data.auction) ? data.auction : [];
    });
  }

  function reserveBadge(car) {
    if (car.noReserve || car.reserve === null || car.reserve === undefined || car.reserve === '') {
      return '<span style="display:inline-block;background:#0f2a44;color:#fff;font-weight:700;padding:2px 10px;border-radius:20px;font-size:13px">No Reserve</span>';
    }
    var m = money(car.reserve);
    return m ? '<span style="display:inline-block;background:#fff7ed;color:#92400e;font-weight:700;padding:2px 10px;border-radius:20px;font-size:13px">Reserve ' + esc(m) + '</span>' : '';
  }
  function topBidLine(car) {
    var m = money(car.topBid);
    if (m) return '<strong>Top bid: ' + esc(m) + '</strong>' + (car.bidCount ? ' (' + Number(car.bidCount) + (Number(car.bidCount) === 1 ? ' bid' : ' bids') + ')' : '');
    return '<strong>No bids yet</strong>';
  }
  function carTitle(car) {
    return [car.year, car.make, car.model].filter(Boolean).join(' ');
  }
  function carCard(car, opts) {
    var title = carTitle(car);
    var photo = (Array.isArray(car.photos) && car.photos[0]) ? car.photos[0] : '';
    var zip = car.sellerZip ? '<span class="tag">ZIP ' + esc(car.sellerZip) + '</span>' : '';
    var bidHtml = '';
    if (opts && opts.bidInline) {
      var a = auth();
      if (a) {
        bidHtml = '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px">'
          + '<input type="text" inputmode="decimal" placeholder="$0.00" aria-label="Your bid for ' + esc(title) + '" data-bid-amount="' + esc(car.stock) + '" style="width:130px;padding:8px;border:2px solid #d7e3ee;border-radius:10px;font-size:15px">'
          + '<button type="button" class="note-save" data-bid="' + esc(car.stock) + '">Place bid</button>'
          + '<span class="form-msg" id="bidMsg-' + esc(car.stock) + '"></span></div>';
      } else {
        bidHtml = '<p style="margin-top:8px"><a href="yard.html" style="color:#007a99;font-weight:700">Log in to bid &rarr;</a></p>';
      }
    } else {
      bidHtml = '<p style="margin-top:8px"><a href="auction-car.html?stock=' + encodeURIComponent(car.stock) + '" style="color:#007a99;font-weight:700">See this car &amp; bid &rarr;</a></p>';
    }
    return '<div class="card">'
      + (photo ? '<img src="' + esc(photo) + '" alt="' + esc(title) + ' — ' + esc(car.stock) + ', front view" style="width:100%;border-radius:10px;margin-bottom:10px" loading="lazy">' : '')
      + '<h3>' + esc(title) + ' ' + reserveBadge(car) + '</h3>'
      + '<p><strong>Stock ' + esc(car.stock) + '</strong></p>'
      + '<p>' + topBidLine(car) + '</p>'
      + '<p>' + (car.sellerZip ? 'Location: ZIP ' + esc(car.sellerZip) + ' &bull; ' : '') + (car.endsAt ? 'Closes ' + esc(car.endsAt) : 'Closes Sunday 6:00 PM') + '</p>'
      + bidHtml
      + '<span class="tag">Weekly Auction</span> ' + zip + ' <span class="tag">' + esc(car.stock) + '</span></div>';
  }
  function unavailableHtml(retryFn) {
    return '<div class="card"><p><strong>The weekly auction isn\'t available right now.</strong></p>'
      + '<p>The auction opens soon — cars can be posted Monday–Saturday, up to 11:59 PM Saturday, and bidding closes Sunday 6:00 PM. Check back soon, or try again.</p>'
      + '<button type="button" class="note-save" id="auctionRetryBtn">Try again</button></div>';
  }
  function wireRetry(container, loadFn) {
    var b = container.querySelector('#auctionRetryBtn');
    if (b) b.addEventListener('click', loadFn);
  }
  function wireBids(container) {
    container.querySelectorAll('[data-bid]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var stock = btn.getAttribute('data-bid');
        var input = container.querySelector('[data-bid-amount="' + stock + '"]');
        var msg = document.getElementById('bidMsg-' + stock);
        var amount = input ? parseFloat(String(input.value).replace(/[^0-9.]/g, '')) : NaN;
        if (!msg) return;
        if (isNaN(amount) || amount <= 0) { msg.textContent = 'Enter a bid amount.'; msg.style.color = '#c2410c'; return; }
        btn.disabled = true;
        msg.textContent = 'Placing your bid…';
        msg.style.color = '';
        placeBid(stock, amount).then(function (res) {
          btn.disabled = false;
          if (!res || !res.ok) {
            msg.textContent = 'Couldn\'t place that bid — ' + ((res && res.error) || 'try again.') ;
            msg.style.color = '#c2410c';
            return;
          }
          var m = money(res.topBid);
          msg.textContent = m ? 'Bid placed — top bid is now ' + m + '.' : 'Bid placed.';
          msg.style.color = '#16a34a';
          /* Refresh the list so the top bid shown is the new one. */
          var box = $('yardAuctionBox') || $('auctionList');
          if (box && box.dataset && box.dataset.auctionLoaded) loadInto(box, true);
        }).catch(function () {
          btn.disabled = false;
          msg.textContent = 'Couldn\'t place that bid — check your connection and try again.';
          msg.style.color = '#c2410c';
        });
      });
    });
  }
  function placeBid(stock, amount) {
    var a = auth();
    if (!a) return Promise.resolve({ ok: false, error: 'Log in to bid.' });
    return fetch(YARD_SYNC_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ type: 'yardSync', action: 'placeBid', code: a.code, pin: a.pin, stock: stock, amount: amount })
    }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }
  function loadInto(container, bidInline) {
    container.innerHTML = '<div class="card"><p><strong>Loading this week\'s auction…</strong></p></div>';
    fetchAuction().then(function (cars) {
      container.dataset.auctionLoaded = '1';
      if (!cars.length) {
        container.innerHTML = '<div class="card"><p><strong>No cars in this week\'s auction yet.</strong></p><p>Cars can be posted Monday–Saturday, up to 11:59 PM Saturday. Bidding closes Sunday 6:00 PM.</p></div>';
        return;
      }
      container.innerHTML = cars.map(function (c) { return carCard(c, { bidInline: bidInline }); }).join('');
      wireBids(container);
    }).catch(function () {
      container.innerHTML = unavailableHtml();
      wireRetry(container, function () { loadInto(container, bidInline); });
    });
  }
  /* Portal view (yard.html): the yard/dealer/individual/admin sees
     the auction with inline bidding, using their login session. */
  function renderPortalAuction() {
    var box = $('yardAuctionBox');
    if (!box) return;
    /* Admin (MOE) close control (Dec 10 2026, Car): the weekly
       auction closes Sunday 6:00 PM and closeAuction is
       admin-triggered — POST {type:'yardSync', action:'closeAuction',
       code:'MOE', pin}. Until the backend lands, a graceful "not
       available yet" state, never a crash. */
    var wrap = $('adminCloseAuctionWrap');
    var isAdminPortal = false;
    try { isAdminPortal = (typeof CURRENT_YARD !== 'undefined' && String(CURRENT_YARD).toUpperCase() === 'MOE'); } catch (e) { /* not in portal */ }
    if (wrap) {
      wrap.style.display = isAdminPortal ? '' : 'none';
      var btn = $('closeAuctionBtn');
      if (btn && isAdminPortal && !btn.dataset.wired) {
        btn.dataset.wired = '1';
        btn.addEventListener('click', function () {
          var m = $('closeAuctionMsg');
          var a = auth();
          if (!a) { if (m) { m.textContent = 'Log in as admin to close the auction.'; m.style.color = '#c2410c'; } return; }
          if (!window.confirm('Close this week\'s auction? Cars whose reserve was met are awarded, and counter-offers go out for the rest.')) return;
          btn.disabled = true;
          if (m) { m.textContent = 'Closing the auction…'; m.style.color = ''; }
          fetch(YARD_SYNC_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ type: 'yardSync', action: 'closeAuction', code: 'MOE', pin: a.pin })
          }).then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
          }).then(function (res) {
            btn.disabled = false;
            if (!res || !res.ok) throw new Error((res && res.error) || 'server error');
            var bits = [];
            if (res.awarded !== undefined) bits.push(res.awarded + (Number(res.awarded) === 1 ? ' car awarded' : ' cars awarded'));
            if (res.counterOffers !== undefined) bits.push(res.counterOffers + ' counter-offer' + (Number(res.counterOffers) === 1 ? '' : 's') + ' created');
            if (m) { m.textContent = bits.length ? 'Auction closed — ' + bits.join(', ') + '.' : 'Auction closed.'; m.style.color = '#16a34a'; }
            renderPortalAuction();
          }).catch(function () {
            btn.disabled = false;
            if (m) { m.textContent = 'Closing the auction isn\'t available yet — try again after the next backend update.'; m.style.color = '#c2410c'; }
          });
        });
      }
    }
    loadInto(box, true);
  }
  /* Public listing page (auction.html). */
  function renderAuctionPage() {
    var box = $('auctionList');
    if (!box) return;
    loadInto(box, false);
  }
  /* Public detail page (auction-car.html?stock=XXX): the car, its
     photos, reserve / No Reserve, top bid, and the bid form. If the
     visitor is not logged in, a small code + PIN form verifies them
     first (same server check as the yard login; PIN stays in memory
     for this page only). */
  function renderAuctionDetail() {
    var box = $('auctionDetail');
    if (!box) return;
    var params = new URLSearchParams(window.location.search || '');
    var stock = (params.get('stock') || '').trim().toUpperCase();
    if (!stock) {
      box.innerHTML = '<div class="card"><p><strong>No car picked.</strong></p><p><a href="auction.html" style="color:#007a99;font-weight:700">Back to the weekly auction &rarr;</a></p></div>';
      return;
    }
    box.innerHTML = '<div class="card"><p><strong>Loading this car…</strong></p></div>';
    fetchAuction().then(function (cars) {
      var car = null;
      cars.forEach(function (c) { if (String(c.stock || '').toUpperCase() === stock) car = c; });
      if (!car) {
        box.innerHTML = '<div class="card"><p><strong>That car isn\'t in this week\'s auction.</strong></p><p>It may have sold, or the auction may not be open yet. <a href="auction.html" style="color:#007a99;font-weight:700">Back to the weekly auction &rarr;</a></p></div>';
        return;
      }
      var title = carTitle(car);
      var photos = Array.isArray(car.photos) ? car.photos.filter(Boolean) : [];
      var thumbs = photos.map(function (p, i) {
        return '<img src="' + esc(p) + '" alt="' + esc(title) + ' — ' + esc(car.stock) + ', photo ' + (i + 1) + '" style="width:32%;border-radius:8px;margin:2px" loading="lazy">';
      }).join('');
      var a = auth();
      var bidSection = '';
      if (a) {
        bidSection = '<div class="card"><h3 style="margin-top:0">Place a bid</h3>'
          + '<p>Logged in as <strong class="yard-code">' + esc(a.code) + '</strong>.</p>'
          + '<label for="bidAmount">Your bid</label>'
          + '<input id="bidAmount" type="text" inputmode="decimal" placeholder="$0.00" style="width:160px;padding:10px;border:2px solid #d7e3ee;border-radius:10px;font-size:16px">'
          + ' <button type="button" class="note-save" id="bidPlaceBtn">Place bid</button>'
          + '<p class="form-msg" id="bidDetailMsg"></p>'
          + '<p style="font-size:14px">If the reserve is not met when the auction closes Sunday 6:00 PM, the car is not awarded — the top bidder gets a chance to make a counter-offer to the seller.</p></div>';
      } else {
        var savedCode = '';
        try { savedCode = sessionStorage.getItem('mopull-yard-session') || ''; } catch (e) { /* no saved code */ }
        bidSection = '<div class="card"><h3 style="margin-top:0">Log in to bid</h3>'
          + '<p>Any approved login can bid — yard, dealer, or individual. Enter your 3-letter code and PIN.</p>'
          + '<label for="bidCode">Your code (3 letters)</label>'
          + '<input id="bidCode" type="text" maxlength="3" placeholder="INT" value="' + esc(savedCode) + '" style="text-transform:uppercase;width:120px;padding:10px;border:2px solid #d7e3ee;border-radius:10px;font-size:16px">'
          + '<label for="bidPin" style="display:block;margin-top:8px">Your PIN (4 numbers)</label>'
          + '<input id="bidPin" type="password" inputmode="numeric" maxlength="4" placeholder="••••" style="width:120px;padding:10px;border:2px solid #d7e3ee;border-radius:10px;font-size:16px">'
          + ' <button type="button" class="note-save" id="bidLoginBtn">Log In &amp; Bid</button>'
          + '<p class="form-msg" id="bidDetailMsg"></p>'
          + '<p style="font-size:14px">No login yet? <a href="signup.html" style="color:#007a99;font-weight:700">Create new account &rarr;</a></p></div>';
      }
      box.innerHTML = '<div class="card">'
        + (photos[0] ? '<img src="' + esc(photos[0]) + '" alt="' + esc(title) + ' — ' + esc(car.stock) + ', front view" style="width:100%;border-radius:10px;margin-bottom:10px">' : '')
        + '<h3>' + esc(title) + ' ' + reserveBadge(car) + '</h3>'
        + '<p><strong>Stock ' + esc(car.stock) + '</strong></p>'
        + '<p>' + topBidLine(car) + '</p>'
        + '<p>' + (car.sellerZip ? 'Location: ZIP ' + esc(car.sellerZip) + ' &bull; ' : '') + (car.endsAt ? 'Closes ' + esc(car.endsAt) : 'Closes Sunday 6:00 PM') + '</p>'
        + (thumbs ? '<p>' + thumbs + '</p>' : '')
        + '<p><a href="auction.html" style="color:#007a99;font-weight:700">&larr; Back to the weekly auction</a></p>'
        + '</div>' + bidSection;
      var loginBtn = $('bidLoginBtn');
      if (loginBtn) loginBtn.addEventListener('click', function () {
        var code = ($('bidCode').value || '').trim().toUpperCase();
        var pin = ($('bidPin').value || '').trim();
        var m = $('bidDetailMsg');
        if (!/^[A-Z]{3}$/.test(code) || !pin) { if (m) { m.textContent = 'Enter your 3-letter code and PIN.'; m.style.color = '#c2410c'; } return; }
        loginBtn.disabled = true;
        if (m) { m.textContent = 'Checking…'; m.style.color = ''; }
        fetch(YARD_SYNC_URL + '?action=verifyPin&code=' + encodeURIComponent(code) + '&pin=' + encodeURIComponent(pin))
          .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
          .then(function (res) {
            loginBtn.disabled = false;
            if (!res || !res.ok) { if (m) { m.textContent = 'Wrong code or PIN — please try again.'; m.style.color = '#c2410c'; } return; }
            AUTH.code = code; AUTH.pin = pin;
            try { sessionStorage.setItem('mopull-yard-session', code); } catch (e) { /* no storage */ }
            renderAuctionDetail();
          })
          .catch(function () {
            loginBtn.disabled = false;
            if (m) { m.textContent = 'Could not reach the server — check your connection and try again.'; m.style.color = '#c2410c'; }
          });
      });
      var placeBtn = $('bidPlaceBtn');
      if (placeBtn) placeBtn.addEventListener('click', function () {
        var input = $('bidAmount');
        var m = $('bidDetailMsg');
        var amount = input ? parseFloat(String(input.value).replace(/[^0-9.]/g, '')) : NaN;
        if (!m) return;
        if (isNaN(amount) || amount <= 0) { m.textContent = 'Enter a bid amount.'; m.style.color = '#c2410c'; return; }
        var top = money(car.topBid);
        if (top !== null && amount <= Number(car.topBid)) { m.textContent = 'Your bid has to be more than the top bid (' + top + ').'; m.style.color = '#c2410c'; return; }
        placeBtn.disabled = true;
        m.textContent = 'Placing your bid…';
        m.style.color = '';
        placeBid(car.stock, amount).then(function (res) {
          placeBtn.disabled = false;
          if (!res || !res.ok) {
            m.textContent = 'Couldn\'t place that bid — ' + ((res && res.error) || 'try again.');
            m.style.color = '#c2410c';
            return;
          }
          var nm = money(res.topBid);
          m.textContent = nm ? 'Bid placed — top bid is now ' + nm + '.' : 'Bid placed.';
          m.style.color = '#16a34a';
          renderAuctionDetail();
        }).catch(function () {
          placeBtn.disabled = false;
          m.textContent = 'Couldn\'t place that bid — check your connection and try again.';
          m.style.color = '#c2410c';
        });
      });
    }).catch(function () {
      box.innerHTML = unavailableHtml();
      wireRetry(box, renderAuctionDetail);
    });
  }

  window.renderPortalAuction = renderPortalAuction;
  window.renderAuctionPage = renderAuctionPage;
  window.renderAuctionDetail = renderAuctionDetail;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { renderAuctionPage(); renderAuctionDetail(); });
  } else {
    renderAuctionPage();
    renderAuctionDetail();
  }
})();
