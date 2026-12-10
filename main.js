// MoPull Auto — lead form wiring (see README.md, internal only).
// Paste the Apps Script Web App URL below to start saving leads AND photos.
// Visitors never see where leads go: forms just show a thank-you message.
const SHEET_URL = 'https://script.google.com/macros/s/AKfycbw0EkSo_QzC0YukRPEQ_qjjhbGORjZ5sQx8ZbPqiGAQpzvWHnTk3waOLMTEaupHHu23bg/exec';

// Photos: at most 6 per form, compressed in the browser before sending.
const MAX_PHOTOS = 6;
const MAX_PHOTO_PX = 1200;   // longest side, pixels
const PHOTO_QUALITY = 0.8;   // JPEG quality
const MAX_TOTAL_BYTES = 9 * 1024 * 1024; // ~9 MB of base64 data per form

// --- Instant offer calculator (buy.html) ---
// Ported from the car estimator demo. Pricing data is internal only:
// customers see the quote, never the underlying values.
// Formula: clean title -> quote = max(floor, cleanWholesale x 0.5);
// salvage / no title -> quote = max(floor, salvageAnchor x title x 0.5).
// Clean-wholesale base = Manheim/ADESA (MMR) proxy; salvage base = Copart/IAAI.
// Floor: $400 sedan/car, $450 SUV/van, $500 pickup.
var EST = {
  // Clean-wholesale (Manheim/ADESA) researched bases: "year|Make|Model" -> clean wholesale value.
  // 2019 Jeep Grand Cherokee ~$9,200 (clean-wholesale proxy; KBB trade-in $8,830-$12,400).
  // These bases already reflect typical mileage for the car, so no extra mileage adjustment on them.
  CLEAN_BASE: { '2019|Jeep|Grand Cherokee': 9200 },
  // Clean wholesale runs ~1.5x the salvage-auction anchor for models without a researched clean base.
  // The 1.5x bump does NOT apply to high-mileage (>150k mi) or older-than-10-years cars (Car, Dec 5 2026).
  CLEAN_MULT: 1.5,
  FLOOR: { sedan: 400, suv: 450, van: 450, truck: 500 },
  BAND_MULT: [2.0, 1.5, 1.2, 1.0], // mileage bands <50k, 50-100k, 100-150k, >150k
  COND: { Excellent: 1.1, Good: 1.0, Fair: 0.9, Poor: 0.8, 'Not Running': 0.8 },
  RUN: { runs: 1.0, starts: 0.85, norr: 0.58 },
  // Exact researched entries: key "year|Make|Model" -> overall + mileage-band values.
  EXACT: {
    '2015|Honda|Accord': { overall: 1700, bands: [3900, 2850, 2200, 1300], titleClean: 1.30 },
    '2019|Nissan|Altima': { overall: 3000, bands: [4000, 3450, 2950, 2400], titleClean: 1.19 },
    '2008|Chevrolet|Malibu': { overall: 325, bands: [413, 413, 375, 300] },
    '2003|Honda|CR-V': { overall: 475, bands: [1275, 1275, 650, 475] },
    '2008|Nissan|Rogue': { overall: 400, bands: [413, 663, 425, 375] },
    '2013|Nissan|Rogue': { overall: 425, bands: [1075, 750, 475, 400] },
    '2008|Honda|Accord': { overall: 450, bands: [388, 1625, 700, 425] },
    '2015|Nissan|Sentra': { overall: 625, bands: [1200, 925, 650, 450] },
    '2007|Mitsubishi|Outlander': { overall: 325, bands: [425, 425, 425, 300] },
    '2003|BMW|Z4': { overall: 725, bands: [1225, 1225, 738, 550] },
    '2008|Ford|Explorer': { overall: 450, bands: [1013, 1013, 538, 425] },
    '2012|Audi|Q5': { overall: 550, bands: [1150, 1150, 713, 450] },
    '2010|Acura|MDX': { overall: 550, bands: [1225, 1225, 1225, 500] },
    '2003|Jeep|Liberty': { overall: 300, bands: [425, 425, 400, 300] },
    '2004|Volvo|S60': { overall: 325, bands: [375, 375, 375, 275] },
    '2001|Infiniti|I30': { overall: 375, bands: [400, 400, 388, 200] },
    '2009|Pontiac|G6': { overall: 300, bands: [400, 400, 338, 300] },
    '1997|Nissan|Sentra': { overall: 250, bands: [250, 250, 250, 250] }
  },
  // Model year-band ranges [low, high] per band 2000-06, 2007-12, 2013-16, 2017-20, 2021-26.
  MODEL_BANDS: {
    'Toyota|Camry': [[325, 525], [725, 1875], [2000, 2450], [2700, 5600], [6600, 13413]],
    'Toyota|Corolla': [[350, 975], [1050, 1750], [1900, 2550], [3000, 4300], [4425, 7700]],
    'Toyota|RAV4': [[525, 1150], [1250, 2250], [3975, 4950], [5100, 8850], [9500, 20500]],
    'Toyota|Tacoma': [null, [4400, 5125], [5600, 7900], [10550, 10550], [11100, 18800]],
    'Toyota|Tundra': [[1238, 1238], [3550, 4050], null, null, [13450, 23900]],
    'Honda|Civic': [[375, 475], [550, 1050], [1450, 2900], [3350, 4450], [5100, 8900]],
    'Honda|Accord': [[325, 425], [450, 875], [1700, 2800], [3100, 5300], [6175, 11050]],
    'Honda|CR-V': [[700, 875], [1200, 2550], [2700, 4050], [5800, 8100], [9275, 15025]],
    'Ford|F-150': [[500, 875], [800, 2000], [2300, 4550], [6300, 7700], [10100, 20500]],
    'Chevrolet|Silverado': [[1200, 1200], [1500, 1813], [1925, 4550], [5700, 9100], [9600, 18100]],
    'Hyundai|Elantra': [[250, 425], [400, 700], [775, 1100], [1550, 2600], [3650, 6500]],
    'Nissan|Altima': [null, [400, 400], [525, 900], [1000, 1000], [3325, 9900]],
    'Nissan|Rogue': [null, [400, 475], [525, 1150], [1600, 2750], [5200, 8600]],
    'Nissan|Titan': [[575, 625], null, null, [4800, 5900], [6300, 11500]],
    'Jeep|Grand Cherokee': [null, [1100, 1100], [1250, 3000], [5350, 6600], [7000, 15150]],
    'Jeep|Wrangler': [null, null, null, null, [11575, 18300]],
    'Volkswagen|Jetta': [[325, 325], [350, 600], [650, 1200], [1950, 3200], [3700, 7113]],
    'Subaru|Outback': [[275, 275], [650, 650], null, null, [5700, 15425]],
    'Subaru|Forester': [null, null, [1150, 1475], [1700, 4025], [4750, 9600]],
    'Mazda|CX-5': [null, null, [2150, 2900], [4350, 5075], [5850, 6650]],
    'Lexus|RX': [[525, 1200], [1100, 3950], [5300, 10700], [13625, 13625], [14500, 27000]],
    'BMW|3 Series': [[425, 425], [500, 600], null, [6400, 6400], null],
    'BMW|X5': [[1050, 1050], [1050, 1050], [4675, 4675], [12400, 12400], [22000, 34000]],
    'Tesla|Model 3': [null, null, null, [5675, 5750], [6700, 14125]],
    'Chrysler|Pacifica': [[350, 350], [350, 350], [2550, 2550], [3100, 3100], [6000, 12550]],
    'Dodge|Durango': [[975, 975], [975, 975], [2550, 2550], [4050, 4050], [7100, 11100]],
    'Mini|Cooper': [[413, 413], null, [750, 750], [2250, 2250], [5375, 11150]]
  },
  MODEL_TYPICAL: {
    'Toyota|Camry': 2350, 'Toyota|Corolla': 2500, 'Toyota|RAV4': 5100, 'Toyota|Tacoma': 7000,
    'Toyota|Tundra': 4700, 'Toyota|Prius': 1425, 'Toyota|Highlander': 6000, 'Toyota|Sienna': 5000,
    'Honda|Civic': 2350, 'Honda|Accord': 1900, 'Honda|CR-V': 3600, 'Honda|Pilot': 4000, 'Honda|Odyssey': 4000,
    'Ford|F-150': 3450, 'Ford|Escape': 1100, 'Ford|Fusion': 700, 'Ford|Explorer': 1900, 'Ford|Mustang': 3200,
    'Chevrolet|Silverado': 4050, 'Chevrolet|Equinox': 1800, 'Chevrolet|Malibu': 900,
    'Nissan|Altima': 1025, 'Nissan|Rogue': 1750, 'Nissan|Sentra': 1150, 'Nissan|Frontier': 3000, 'Nissan|Titan': 2250,
    'Jeep|Grand Cherokee': 3050, 'Jeep|Wrangler': 5575,
    'Hyundai|Elantra': 1700, 'Hyundai|Sonata': 975, 'Hyundai|Santa Fe': 2600, 'Hyundai|Tucson': 2500,
    'Kia|Sorento': 2400, 'Kia|Sportage': 3000, 'Kia|Telluride': 6975,
    'Volkswagen|Jetta': 1300, 'Volkswagen|Tiguan': 4150,
    'Subaru|Outback': 1675, 'Subaru|Forester': 1550,
    'Mazda|CX-5': 2900, 'Mazda|Mazda3': 2700,
    'Lexus|RX': 4600, 'Acura|MDX': 750,
    'Mercedes-Benz|C-Class': 2250, 'Mercedes-Benz|E-Class': 1800, 'Mercedes-Benz|GLC': 8100,
    'Audi|A4': 1300, 'Audi|Q5': 4000, 'Audi|Q7': 4725,
    'Tesla|Model 3': 7000, 'Tesla|Model Y': 9725,
    'BMW|X5': 4550, 'BMW|X3': 4300, 'BMW|3 Series': 1250, 'BMW|5 Series': 1800,
    'Dodge|Durango': 2750, 'Chrysler|Pacifica': 3700, 'Dodge|Charger': 3000,
    'Mini|Cooper': 1025, 'Volvo|S60': 350, 'Volvo|XC60': 6375, 'Volvo|XC90': 6150
  },
  MAKE_MEDIAN: {
    Toyota: 3000, Ford: 1400, Honda: 2250, Chevrolet: 1600, Nissan: 1300, Hyundai: 1950,
    Kia: 2000, Jeep: 2025, Subaru: 1550, Dodge: 1000, GMC: 2600, 'Volkswagen': 1650,
    BMW: 3500, Mazda: 2200, 'Mercedes-Benz': 3600, Lexus: 3700, Ram: 4550, Chrysler: 875,
    Buick: 900, Audi: 3450, Acura: 1600, Tesla: 9213, Cadillac: 1550, Infiniti: 1450, Mitsubishi: 1950
  },
  YEAR_FACTOR_PTS: [[1997, 0.16], [2000, 0.18], [2003, 0.20], [2006, 0.26], [2009, 0.38], [2012, 0.52], [2014, 0.85], [2016, 1.05], [2018, 1.55], [2020, 2.0], [2022, 2.9], [2024, 3.6], [2026, 4.3]],
  YEAR_BASE_PTS: [[1997, 300], [2000, 320], [2003, 350], [2005, 365], [2007, 390], [2009, 425], [2011, 500], [2013, 575], [2015, 950], [2016, 1150], [2018, 2100], [2019, 3000], [2021, 4300], [2023, 5800], [2026, 7600]],
  PREMIUM: ['BMW', 'Mercedes-Benz', 'Audi', 'Acura', 'Infiniti', 'Volvo', 'Lincoln', 'Lexus', 'Cadillac', 'Tesla'],
  SUV_MODELS: ['RAV4', 'Highlander', '4Runner', 'CR-V', 'Pilot', 'Explorer', 'Escape', 'Equinox', 'Tahoe', 'Rogue', 'Pathfinder', 'X3', 'X5', 'X1', 'GLC', 'GLE', 'Q5', 'Q7', 'Tucson', 'Santa Fe', 'Sorento', 'Sportage', 'Telluride', 'Wrangler', 'Cherokee', 'Grand Cherokee', 'Compass', 'Acadia', 'Terrain', 'Yukon', 'Outback', 'Forester', 'CX-5', 'CX-9', 'RX', 'NX', 'GX', 'MDX', 'RDX', 'QX60', 'QX50', 'QX80', 'Durango', 'Escalade', 'XT5', 'XC60', 'XC90', 'XC40', 'Outlander', 'Eclipse Cross', 'Model Y', 'Model X', 'Range Rover', 'Discovery', 'Defender', 'Cayenne', 'Macan', 'Tiguan', 'Encore', 'Enclave'],
  TRUCK_MODELS: ['Tacoma', 'Tundra', 'F-150', 'Silverado', 'Frontier', 'Titan', 'Sierra', '1500', '2500', '3500', 'Gladiator'],
  VAN_MODELS: ['Sienna', 'Odyssey', 'Pacifica', 'Town & Country', 'Grand Caravan'],
  MODELS_BY_MAKE: {
    Toyota: ['Camry', 'Corolla', 'RAV4', 'Highlander', 'Tacoma', 'Tundra', 'Prius', '4Runner', 'Sienna', 'Other'],
    Honda: ['Civic', 'Accord', 'CR-V', 'Pilot', 'Odyssey', 'Other'],
    Ford: ['F-150', 'Explorer', 'Escape', 'Mustang', 'Focus', 'Fusion', 'Other'],
    Chevrolet: ['Silverado', 'Malibu', 'Equinox', 'Tahoe', 'Cruze', 'Camaro', 'Other'],
    Nissan: ['Altima', 'Rogue', 'Sentra', 'Pathfinder', 'Frontier', 'Titan', 'Other'],
    BMW: ['3 Series', '5 Series', 'X3', 'X5', 'X1', 'Other'],
    'Mercedes-Benz': ['C-Class', 'E-Class', 'GLC', 'GLE', 'Other'],
    Audi: ['A3', 'A4', 'A6', 'Q5', 'Q7', 'Other'],
    Hyundai: ['Elantra', 'Sonata', 'Tucson', 'Santa Fe', 'Other'],
    Kia: ['Sorento', 'Sportage', 'Forte', 'Telluride', 'K5', 'Other'],
    Jeep: ['Wrangler', 'Cherokee', 'Grand Cherokee', 'Compass', 'Gladiator', 'Other'],
    Ram: ['1500', '2500', '3500', 'Other'],
    GMC: ['Sierra', 'Acadia', 'Terrain', 'Yukon', 'Other'],
    Subaru: ['Outback', 'Forester', 'Impreza', 'WRX', 'Other'],
    Mazda: ['Mazda3', 'CX-5', 'CX-9', 'Other'],
    Lexus: ['RX', 'ES', 'IS', 'NX', 'GX', 'Other'],
    Acura: ['MDX', 'TLX', 'RDX', 'Other'],
    Infiniti: ['Q50', 'QX60', 'QX50', 'QX80', 'Other'],
    Chrysler: ['300', 'Pacifica', 'Town & Country', 'Other'],
    Dodge: ['Charger', 'Challenger', 'Durango', 'Grand Caravan', 'Other'],
    Buick: ['Encore', 'Enclave', 'LaCrosse', 'Other'],
    Cadillac: ['Escalade', 'XT5', 'CTS', 'Other'],
    Volvo: ['S60', 'XC60', 'XC90', 'XC40', 'Other'],
    Mitsubishi: ['Outlander', 'Eclipse Cross', 'Mirage', 'Other'],
    Tesla: ['Model 3', 'Model Y', 'Model S', 'Model X', 'Other'],
    'Land Rover': ['Range Rover', 'Discovery', 'Defender', 'Other'],
    Porsche: ['Cayenne', 'Macan', 'Panamera', '911', 'Other'],
    Mini: ['Cooper', 'Other'],
    Fiat: ['500', '500X', 'Other'],
    Volkswagen: ['Jetta', 'Passat', 'Tiguan', 'Other'],
    Pontiac: ['G6', 'Other'],
    Saturn: ['Other'], Scion: ['Other'], Genesis: ['Other'], 'Alfa Romeo': ['Other'], Jaguar: ['Other'],
    Other: ['Other']
  }
};
function estInterp(pts, x) {
  if (x <= pts[0][0]) { return pts[0][1]; }
  for (var i = 1; i < pts.length; i++) {
    if (x <= pts[i][0]) {
      var p0 = pts[i - 1], p1 = pts[i];
      return p0[1] + (p1[1] - p0[1]) * (x - p0[0]) / (p1[0] - p0[0]);
    }
  }
  return pts[pts.length - 1][1];
}
function estMileageBand(mileage) {
  if (mileage == null || isNaN(mileage)) { return null; }
  if (mileage < 50000) { return 0; }
  if (mileage < 100000) { return 1; }
  if (mileage <= 150000) { return 2; }
  return 3;
}
function estYearBandIdx(year) {
  if (year <= 2006) { return 0; }
  if (year <= 2012) { return 1; }
  if (year <= 2016) { return 2; }
  if (year <= 2020) { return 3; }
  return 4;
}
function estYearBandRange(year) {
  return [[2000, 2006], [2007, 2012], [2013, 2016], [2017, 2020], [2021, 2026]][estYearBandIdx(year)];
}
function estTypeForModel(model) {
  if (EST.TRUCK_MODELS.indexOf(model) >= 0) { return 'truck'; }
  if (EST.VAN_MODELS.indexOf(model) >= 0) { return 'van'; }
  if (EST.SUV_MODELS.indexOf(model) >= 0) { return 'suv'; }
  return 'sedan';
}
// Pure pricing function. Input: {year, make, model, type, mileage, condition, running, title}
// Returns {price, low, floored, basis, anchor}.
function computeQuote(inp) {
  var year = parseInt(inp.year, 10) || 0;
  var make = inp.make || 'Other';
  var model = (inp.model || 'Other').split('/')[0].trim();
  var type = inp.type || estTypeForModel(model);
  var mileage = (inp.mileage === '' || inp.mileage == null) ? null : parseInt(inp.mileage, 10);
  var band = estMileageBand(mileage);
  var condF = EST.COND[inp.condition] || 1.0;
  var runF = EST.RUN[inp.running] || 1.0;
  var titleF;
  if (inp.title === 'notitle') { titleF = 0.65; }
  else if (inp.title === 'salvage') { titleF = 1.0; }
  else { titleF = (year >= 2015) ? 1.25 : 1.0; }
  var anchor = null, basis = 'Broad estimate';
  // Layer 1: exact researched entry.
  var ex = EST.EXACT[year + '|' + make + '|' + model];
  if (ex) {
    if (inp.title === 'clean' && ex.titleClean) { titleF = ex.titleClean; }
    anchor = (band != null && ex.bands[band] != null) ? ex.bands[band] : ex.overall;
    basis = 'Researched price for this exact car';
  } else {
    // Relative mileage factor for layers 2-4.
    var expectedBand = (year >= 2021) ? 1 : (year >= 2013) ? 2 : 3;
    var relMileage = 1;
    if (band != null) {
      relMileage = Math.max(0.6, Math.min(1.5, EST.BAND_MULT[band] / EST.BAND_MULT[expectedBand]));
    }
    // Layer 2: model year-band range.
    var mb = EST.MODEL_BANDS[make + '|' + model];
    if (mb) {
      var cell = mb[estYearBandIdx(year)];
      if (cell) {
        var yr = estYearBandRange(year);
        var pos = Math.max(0, Math.min(1, (year - yr[0]) / Math.max(1, (yr[1] - yr[0]))));
        // A single-value cell is a true band median (already reflects that
        // band's typical mileage), so no relative-mileage adjustment on it.
        var rel = (cell[0] === cell[1]) ? 1 : relMileage;
        anchor = (cell[0] + (cell[1] - cell[0]) * pos) * rel;
        basis = 'Model data for this year group';
      }
    }
    // Layer 3: model typical x year factor.
    if (anchor == null) {
      var typ = EST.MODEL_TYPICAL[make + '|' + model];
      if (typ != null) {
        anchor = typ * estInterp(EST.YEAR_FACTOR_PTS, year) * relMileage;
        basis = 'Model average, adjusted for year';
      }
    }
    // Layer 4: make median x year factor.
    if (anchor == null) {
      var mm = EST.MAKE_MEDIAN[make];
      if (mm != null) {
        anchor = mm * estInterp(EST.YEAR_FACTOR_PTS, year) * relMileage;
        basis = 'Make-level estimate';
      }
    }
    // Layer 5: generic year curve.
    if (anchor == null) {
      var bodyMult = type === 'suv' ? 1.15 : type === 'truck' ? 1.3 : type === 'van' ? 1.05 : 1;
      var prem = EST.PREMIUM.indexOf(make) >= 0 ? 1.15 : 1;
      anchor = estInterp(EST.YEAR_BASE_PTS, year) * (band != null ? EST.BAND_MULT[band] : 1) * prem * bodyMult;
      basis = 'Broad estimate';
    }
  }
  var floor = EST.FLOOR[type] || 400;
  var raw;
  if (inp.title === 'clean') {
    // Clean title + run-and-drive: Manheim/ADESA clean-wholesale base, quote = 50% of it.
    // The old title premium (titleF) is NOT applied here — it was a salvage-base fudge.
    var cleanBase = EST.CLEAN_BASE[year + '|' + make + '|' + model];
    // No clean bump for high-mileage (>150k mi) or more than 10 years old (Car, Dec 5 2026):
    // those cars quote off the salvage anchor, not the 1.5x clean-wholesale bump.
    // A researched clean base is real data, so it is never stripped.
    var age = new Date().getFullYear() - year;
    var noBump = (band === 3) || (age > 10);
    var cleanMult = noBump ? 1.0 : EST.CLEAN_MULT;
    var cleanAnchor = (cleanBase != null) ? cleanBase : anchor * cleanMult;
    raw = cleanAnchor * condF * runF * 0.5;
    basis = (noBump && cleanBase == null) ? 'No clean bump (high mileage / over 10 yrs) — 50% rule' : 'Clean wholesale (Manheim/ADESA) — 50% rule';
  } else {
    // Salvage title / no title: Copart/IAAI salvage base, quote = 50% of it.
    raw = anchor * condF * runF * titleF * 0.5;
    basis = 'Salvage auction (Copart/IAAI) — 50% rule';
  }
  var price = Math.max(floor, Math.round(raw));
  var floored = price === floor && raw < floor;
  var low = floored ? floor : Math.max(floor, Math.round(price * 0.9));
  return { price: price, low: low, floored: floored, basis: basis, anchor: anchor };
}
if (typeof window !== 'undefined') { window.MoPullQuote = { compute: computeQuote, EST: EST }; }

// --- Towing instant offer calculator (towing.html) ---
// Pricing is internal only: customers see the final offer + route/distance,
// never the carrier average, the markup, or the rate sources.
// Customer offer = carrier average x 1.5, rounded to the nearest $25.
// Markup rule (Car, Dec 7 2026): when the carrier cost for the job is above
// $500, the markup is 30% (x1.3) instead of 50%. At $500 or under it stays x1.5.
// The threshold uses the adjusted carrier cost (after vehicle/enclosed/
// non-running/heavy adjustments), since that is what the job costs MoPull.
// Carrier average = the higher of the Y7 Central Dispatch band value vs the
// per-mile low end x miles, so drivers actually accept the job. Full table:
// ~/workspace/your_files/towing-rate-table-2026-12-07.md
var TOW = {
  // Route miles from Newark, NJ (07102) by destination ZIP3.
  LANES: {
    '331': 1280, '328': 1020, '336': 1130, '322': 840, '333': 1250,
    '339': 1240, '341': 1310, '334': 1220, '321': 980, '323': 1010,
    '303': 870, '282': 590, '021': 220, '606': 790, '752': 1520,
    '770': 1620, '900': 2780, '191': 90, '200': 230, '152': 320,
    '441': 470, '482': 620, '372': 880, '701': 1330, '850': 2350,
    '802': 1780, '981': 2900, '941': 2900, '891': 2500, '234': 380,
    '232': 310, '212': 190, '276': 480, '294': 680, '314': 760,
    '295': 620, '352': 990, '381': 1090, '631': 1010, '554': 1250,
    '641': 1180, '462': 700, '432': 540, '142': 400, '122': 150,
    '061': 130, '029': 190, '041': 320, '132': 250, '146': 330,
    '185': 120, '181': 90, '171': 170, '198': 130, '235': 370,
    '782': 1660, '787': 1560, '731': 1450, '841': 2180, '972': 2960,
    '921': 2750, '958': 2850, '857': 2300, '871': 1950, '799': 1950,
    '722': 1180, '402': 730, '452': 640, '532': 900, '503': 1130,
    '681': 1250, '837': 2400, '895': 2700
  },
  // Pickup ZIP3 -> extra miles vs Newark (negative = closer to Florida).
  ORIGIN3: { '071': 0, '073': 5, '072': 5, '070': -15, '086': -55, '088': -25, '085': -45, '077': -10, '080': -70, '082': -60, '087': -35 },
  // ZIP3 -> [lat, lon] for the haversine fallback (any lane not in LANES).
  ZIP3: {
    '071': [40.73, -74.17], '073': [40.72, -74.06], '072': [40.66, -74.22],
    '070': [40.65, -74.25], '086': [40.22, -74.76], '088': [40.49, -74.45],
    '085': [40.36, -74.66], '077': [40.35, -74.07], '080': [39.93, -75.02],
    '082': [39.36, -74.43], '087': [39.95, -74.20],
    '331': [25.76, -80.19], '328': [28.54, -81.38], '336': [27.95, -82.46],
    '322': [30.33, -81.66], '333': [26.12, -80.14], '339': [26.64, -81.87],
    '341': [26.14, -81.80], '334': [26.71, -80.05], '321': [29.21, -81.02],
    '323': [30.44, -84.28], '303': [33.75, -84.39], '282': [35.23, -80.84],
    '021': [42.36, -71.06], '606': [41.88, -87.63], '752': [32.78, -96.80],
    '770': [29.76, -95.37], '900': [34.05, -118.24], '191': [39.95, -75.16],
    '200': [38.91, -77.04], '152': [40.44, -79.99], '441': [41.50, -81.69],
    '482': [42.33, -83.05], '372': [36.16, -86.78], '701': [29.95, -90.07],
    '850': [33.45, -112.07], '802': [39.74, -104.99], '981': [47.61, -122.33],
    '941': [37.77, -122.42], '891': [36.17, -115.14], '234': [36.85, -75.98],
    '232': [37.54, -77.46], '212': [39.29, -76.61], '276': [35.78, -78.64],
    '294': [32.78, -79.93], '314': [32.08, -81.09], '295': [33.69, -78.88],
    '352': [33.52, -86.80], '381': [35.15, -90.05], '631': [38.63, -90.20],
    '554': [44.98, -93.27], '641': [39.10, -94.58], '462': [39.77, -86.16],
    '432': [39.96, -83.00], '142': [42.89, -78.88], '122': [42.65, -73.76],
    '061': [41.77, -72.69], '029': [41.82, -71.41], '041': [43.66, -70.26],
    '132': [43.05, -76.15], '146': [43.16, -77.61], '185': [41.41, -75.66],
    '181': [40.60, -75.47], '171': [40.27, -76.88], '198': [39.74, -75.55],
    '235': [36.85, -76.29], '782': [29.42, -98.49], '787': [30.27, -97.74],
    '731': [35.47, -97.52], '841': [40.76, -111.89], '972': [45.52, -122.68],
    '921': [32.72, -117.16], '958': [38.58, -121.49], '857': [32.22, -110.97],
    '871': [35.08, -106.65], '799': [31.76, -106.49], '722': [34.75, -92.29],
    '402': [38.25, -85.76], '452': [39.10, -84.51], '532': [43.04, -87.91],
    '503': [41.59, -93.62], '681': [41.26, -95.93], '837': [43.62, -116.20],
    '895': [39.53, -119.81]
  },
  // Vehicle adjustments on the carrier average, before the markup.
  VEH_ADJ: { Sedan: 0, SUV: 50, Truck: 100, Van: 50, Motorcycle: -100, Other: 0 },
  NON_RUNNING_FEE: 200, // published inoperable range $150-$250, midpoint
  HEAVY_FEE: 200,
  ENCLOSED_MULT: 1.5 // enclosed transport costs ~50% more than open
};
function towHaversineMiles(a, b) {
  var R = 3959, toRad = Math.PI / 180;
  var dLat = (b[0] - a[0]) * toRad, dLon = (b[1] - a[1]) * toRad;
  var la1 = a[0] * toRad, la2 = b[0] * toRad;
  var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.asin(Math.sqrt(h)) * 1.25; // x1.25 road factor
}
function towMiles(pickupZip, dropZip) {
  var p3 = String(pickupZip || '').slice(0, 3);
  var d3 = String(dropZip || '').slice(0, 3);
  if (TOW.LANES[d3] != null && TOW.ORIGIN3[p3] != null) {
    return Math.max(25, TOW.LANES[d3] + TOW.ORIGIN3[p3]);
  }
  var a = TOW.ZIP3[p3] || TOW.ZIP3['071']; // unknown pickup -> Newark
  var b = TOW.ZIP3[d3];
  if (a && b) { return Math.max(25, Math.round(towHaversineMiles(a, b) / 10) * 10); }
  return 800; // unknown destination -> typical regional haul
}
function towCarrier(miles) {
  if (miles <= 100) { return 175; }
  if (miles <= 250) { return Math.max(250, Math.round(1.10 * miles)); }
  if (miles <= 500) { return Math.max(325, Math.round(1.10 * miles)); }
  if (miles <= 800) { return Math.max(525, Math.round(0.75 * miles)); }
  if (miles <= 1200) { return Math.max(550, Math.round(0.75 * miles)); }
  if (miles <= 2000) { return Math.max(650, Math.round(0.65 * miles)); }
  return Math.max(650, Math.round(0.50 * miles));
}
// Pure pricing function. Input: {pickupZip, dropZip, type, runs, enclosed, heavy}
// Returns {miles, carrier, offer}. The carrier average is internal only.
function computeTowQuote(inp) {
  var miles = towMiles(inp.pickupZip, inp.dropZip);
  var carrier = towCarrier(miles);
  carrier += TOW.VEH_ADJ[inp.type] || 0;
  if (inp.enclosed) { carrier = Math.round(carrier * TOW.ENCLOSED_MULT); }
  if (!inp.runs) { carrier += TOW.NON_RUNNING_FEE; }
  if (inp.heavy) { carrier += TOW.HEAVY_FEE; }
  carrier = Math.max(100, carrier);
  var mult = carrier > 500 ? 1.3 : 1.5; // over $500 carrier cost -> 30% markup, else 50%
  var offer = Math.round(carrier * mult / 25) * 25;
  return { miles: miles, carrier: carrier, offer: offer };
}
if (typeof window !== 'undefined') { window.MoPullTow = { compute: computeTowQuote, miles: towMiles, carrier: towCarrier, TOW: TOW }; }

// --- VIN decode: 10th char = model year; WMI (first 3) = make; VDS = model where known ---
var VIN_YEAR = {A:2010,B:2011,C:2012,D:2013,E:2014,F:2015,G:2016,H:2017,J:2018,K:2019,L:2020,M:2021,N:2022,P:2023,R:2024,S:2025,T:2026,V:2027,'1':2001,'2':2002,'3':2003,'4':2004,'5':2005,'6':2006,'7':2007,'8':2008,'9':2009};
var VIN_MAKE = {'1HG':'Honda','2HG':'Honda','19X':'Honda','JHM':'Honda','1N4':'Nissan','JN1':'Nissan','JN8':'Nissan','JT2':'Toyota','JT3':'Toyota','JTD':'Toyota','JTK':'Toyota','2T1':'Toyota','4T1':'Toyota','5TD':'Toyota','1G1':'Chevrolet','1GC':'Chevrolet','3GC':'Chevrolet','1FT':'Ford','1FM':'Ford','1FA':'Ford','WBA':'BMW','WBS':'BMW','WAU':'Audi','WA1':'Audi','WVW':'Volkswagen','1VW':'Volkswagen','3VW':'Volkswagen','1C4':'Jeep','1J4':'Jeep','1C6':'Ram','3C6':'Ram','2HK':'Honda','KMH':'Hyundai','KNA':'Kia','KND':'Kia','JF1':'Subaru','JF2':'Subaru','JM1':'Mazda','JM3':'Mazda','JKL':'Lexus','JTH':'Lexus','JTJ':'Lexus','JH4':'Acura','WDD':'Mercedes-Benz','WDC':'Mercedes-Benz','WD4':'Mercedes-Benz','YV1':'Volvo','5YJ':'Tesla','1G6':'Cadillac','1G4':'Buick','SAL':'Land Rover','WP0':'Porsche','WMW':'Mini','1C3':'Chrysler','2C3':'Chrysler','1B3':'Dodge','2B3':'Dodge','1B7':'Dodge','1C8':'Chrysler','1J8':'Jeep'};
var VIN_MODEL = [
  [/^1HGCR2/, 'Accord'], [/^1HGFA1/, 'Civic'], [/^2HGFA1/, 'Civic'], [/^JHMZF1/, 'CR-Z'],
  [/^JT3HN86/, '4Runner'], [/^1N4AB7/, 'Sentra'], [/^1N4AL/, 'Altima'], [/^JN1BV7/, 'Altima'],
  [/^1C4RJFB/, 'Grand Cherokee'], [/^1C4RJF/, 'Grand Cherokee'], [/^1C4RJH/, 'Grand Cherokee'],
  [/^1VWBT7/, 'Passat'], [/^1VWAT7/, 'Passat'], [/^3VW/, 'Jetta'],
  [/^1G1ZE5/, 'Malibu'], [/^1G1ZB5/, 'Cruze'], [/^1FTFW1/, 'F-150'], [/^1FTEW1/, 'F-150'],
  [/^JTDBR3/, 'Corolla'], [/^2T1BUR/, 'Corolla'], [/^4T1BF1/, 'Camry'], [/^JTMBF/, 'RAV4'],
  [/^5TD/, 'Highlander'], [/^KMHD/, 'Elantra'], [/^KMHL/, 'Sonata'], [/^5XYK/, 'Sorento']
];
function decodeVin(raw) {
  var vin = (raw || '').toUpperCase().replace(/[^A-HJ-NPR-Z0-9]/g, '');
  if (vin.length !== 17) { return null; }
  var year = VIN_YEAR[vin.charAt(9)] || null;
  var make = VIN_MAKE[vin.slice(0, 3)] || null;
  var model = null;
  for (var i = 0; i < VIN_MODEL.length; i++) {
    if (VIN_MODEL[i][0].test(vin)) { model = VIN_MODEL[i][1]; break; }
  }
  return { vin: vin, year: year, make: make, model: model };
}
function extractVin(text) {
  var m = (text || '').toUpperCase().replace(/[OQ]/g, '0').replace(/I/g, '1').match(/[A-HJ-NPR-Z0-9]{17}/g);
  if (!m) { return null; }
  for (var i = 0; i < m.length; i++) { if (decodeVin(m[i]) && decodeVin(m[i]).year) { return m[i]; } }
  return m[0];
}
if (typeof window !== 'undefined') { window.MoPullVin = { decode: decodeVin, extract: extractVin }; }

// --- Generic VIN scanner ----------------------------------------------------
// Any button with data-vin-scan gets the camera VIN scanner: photo -> OCR ->
// VIN -> fills the year/make/model fields named by its data-* attributes.
// data-vin / data-year / data-make / data-model / data-model-other / data-msg:
// element IDs to fill. data-photo: hidden file input ID (created if missing).
// buy.html and yard.html have their own handlers and don't use this marker,
// so nothing gets wired twice.
function mopullVinSetField(el, value) {
  if (!el || value == null || value === '') { return false; }
  var v = String(value);
  if (el.tagName === 'SELECT') {
    for (var i = 0; i < el.options.length; i++) {
      if (el.options[i].value === v || el.options[i].text === v) { el.value = el.options[i].value; return true; }
    }
    return false;
  }
  el.value = v;
  return true;
}
function mopullVinFillFromDecoded(decoded, vin, targets) {
  if (targets.vin) { var vEl = document.getElementById(targets.vin); if (vEl) { vEl.value = vin; } }
  if (!decoded) { return []; }
  var bits = [];
  if (decoded.year && targets.year) { if (mopullVinSetField(document.getElementById(targets.year), decoded.year)) { bits.push(decoded.year); } }
  if (decoded.make && targets.make) {
    var makeEl = document.getElementById(targets.make);
    if (makeEl && mopullVinSetField(makeEl, decoded.make)) {
      bits.push(decoded.make);
      // Filling a make select must populate its model list first.
      if (makeEl.tagName === 'SELECT') { makeEl.dispatchEvent(new Event('change', { bubbles: true })); }
      if (decoded.model && targets.model) {
        var modelEl = document.getElementById(targets.model);
        if (modelEl && mopullVinSetField(modelEl, decoded.model)) { bits.push(decoded.model); }
        else if (modelEl && targets.modelOther) {
          // Model not in the list (e.g. 4Runner): use Other + the free-text box.
          if (mopullVinSetField(modelEl, 'Other')) { modelEl.dispatchEvent(new Event('change', { bubbles: true })); }
          var otherEl = document.getElementById(targets.modelOther);
          if (otherEl) { otherEl.value = decoded.model; otherEl.classList.remove('hidden'); }
          bits.push(decoded.model);
        }
      }
    }
  }
  return bits;
}
document.addEventListener('DOMContentLoaded', function () {
  document.querySelectorAll('[data-vin-scan]').forEach(function (btn) {
    var targets = {
      vin: btn.getAttribute('data-vin'),
      year: btn.getAttribute('data-year'),
      make: btn.getAttribute('data-make'),
      model: btn.getAttribute('data-model'),
      modelOther: btn.getAttribute('data-model-other'),
      msg: btn.getAttribute('data-msg'),
      photo: btn.getAttribute('data-photo')
    };
    var photoInput = targets.photo ? document.getElementById(targets.photo) : null;
    if (!photoInput) {
      photoInput = document.createElement('input');
      photoInput.type = 'file';
      photoInput.accept = 'image/*';
      photoInput.setAttribute('capture', 'environment');
      photoInput.className = 'hidden';
      photoInput.setAttribute('aria-hidden', 'true');
      photoInput.tabIndex = -1;
      btn.parentNode.insertBefore(photoInput, btn.nextSibling);
    }
    var msgEl = targets.msg ? document.getElementById(targets.msg) : null;
    btn.addEventListener('click', function () { photoInput.click(); });
    photoInput.addEventListener('change', function () {
      var file = photoInput.files && photoInput.files[0];
      if (!file) { return; }
      btn.disabled = true;
      var origText = btn.textContent;
      btn.textContent = 'Reading VIN…';
      if (msgEl) { msgEl.textContent = 'Reading the VIN from your photo…'; msgEl.style.color = '#00e5ff'; }
      function fail(msg) {
        btn.disabled = false; btn.textContent = origText;
        if (msgEl) { msgEl.textContent = msg; msgEl.style.color = '#ff2d2d'; }
        photoInput.value = '';
      }
      function loadTesseract(cb) {
        if (window.Tesseract) { return cb(); }
        var s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
        s.onload = function () { cb(); };
        s.onerror = function () { fail('Couldn’t load the VIN scanner — type the VIN in, or fill in the year, make and model below.'); };
        document.head.appendChild(s);
      }
      loadTesseract(function () {
        window.Tesseract.recognize(file, 'eng', { tessedit_char_whitelist: 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789' })
          .then(function (res) {
            var vin = (window.MoPullVin && window.MoPullVin.extract) ? window.MoPullVin.extract(res.data && res.data.text) : null;
            btn.disabled = false; btn.textContent = origText;
            photoInput.value = '';
            if (!vin) { return fail('Couldn’t read the VIN from that photo — try again with the VIN plate in focus, or type the VIN in.'); }
            var decoded = (window.MoPullVin && window.MoPullVin.decode) ? window.MoPullVin.decode(vin) : null;
            var bits = mopullVinFillFromDecoded(decoded, vin, targets);
            if (msgEl) {
              msgEl.textContent = bits.length ? 'VIN read: ' + bits.join(' ') + ' — check the fields below, then finish the form.' : 'VIN read — check the fields below, then finish the form.';
              msgEl.style.color = '#00e5ff';
            }
          })
          .catch(function () { fail('Couldn’t read the VIN from that photo — try again, or type the VIN in.'); });
      });
    });
  });
});

// --- Installable web app: "Install App" banner ---------------------------------
// Registered at top level (not inside DOMContentLoaded) so the event can't fire
// before we start listening. Tapping ANYWHERE on the banner installs — the old
// version only worked if you hit the small Install button, and tapping the banner
// text did nothing (bug reported 2026-12-07: "clicked it, wasn't working").
// If the native prompt is dismissed or can't open, the banner swaps to a fallback
// tip (browser menu -> Add to Home screen) instead of silently doing nothing.
var mopullDeferredPrompt = null;
window.addEventListener('beforeinstallprompt', function (e) {
  e.preventDefault();
  mopullDeferredPrompt = e;
  if (document.getElementById('installBar')) { return; }
  if (!document.body) { return; }
  var bar = document.createElement('div');
  bar.id = 'installBar';
  bar.innerHTML = '<span>Get the MoPull app on your phone — tap to install.</span> <button type="button" id="installBtn">Install App</button> <button type="button" id="installDismiss" aria-label="Dismiss">&times;</button>';
  bar.style.cssText = 'position:fixed;left:12px;right:12px;bottom:70px;z-index:999;background:#0a0f1e;color:#fff;border:1px solid #00e5ff;border-radius:12px;padding:12px 14px;display:flex;gap:10px;align-items:center;box-shadow:0 4px 20px rgba(0,0,0,.5);font-size:15px;cursor:pointer';
  function showFallback() {
    bar.innerHTML = '<span>Still want the app? In Chrome tap &#8942; &rarr; Add to Home screen.</span> <button type="button" id="installDismiss" aria-label="Dismiss">&times;</button>';
  }
  function doInstall() {
    var p = mopullDeferredPrompt;
    mopullDeferredPrompt = null;
    if (!p) { showFallback(); return; }
    try {
      var pr = p.prompt();
      if (pr && pr.then) {
        pr.then(function () {
          var choice = p.userChoice;
          if (choice && choice.then) {
            choice.then(function (res) {
              if (res && res.outcome === 'dismissed') { showFallback(); }
              else { bar.remove(); }
            });
          } else { bar.remove(); }
        });
      } else { bar.remove(); }
    } catch (err) { showFallback(); }
  }
  bar.addEventListener('click', function (ev) {
    if (ev.target && ev.target.id === 'installDismiss') { bar.remove(); return; }
    doInstall();
  });
  document.body.appendChild(bar);
});

// iOS Safari never fires beforeinstallprompt — Apple doesn't support the
// automatic install prompt, so iPhone visitors never see the banner above
// (reported 2026-12-07: Car's wife on iPhone got no install prompt, while
// Car's Android did). Show iPhone/iPad visitors a small hint instead with
// the manual steps: Share -> Add to Home Screen. Only in Safari/WebKit,
// only when not already installed (standalone), and only when no bar exists.
(function () {
  function isIOS() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
  }
  function isStandalone() {
    return window.navigator.standalone === true ||
      window.matchMedia('(display-mode: standalone)').matches;
  }
  function showIOSHint() {
    if (document.getElementById('installBar')) { return; }
    if (!document.body) { return; }
    var bar = document.createElement('div');
    bar.id = 'installBar';
    bar.innerHTML = '<span>Get the MoPull app on your iPhone: tap Share, then Add to Home Screen.</span> <button type="button" id="installDismiss" aria-label="Dismiss">&times;</button>';
    bar.style.cssText = 'position:fixed;left:12px;right:12px;bottom:70px;z-index:999;background:#0a0f1e;color:#fff;border:1px solid #00e5ff;border-radius:12px;padding:12px 14px;display:flex;gap:10px;align-items:center;box-shadow:0 4px 20px rgba(0,0,0,.5);font-size:15px';
    bar.addEventListener('click', function (ev) {
      if (ev.target && ev.target.id === 'installDismiss') { bar.remove(); }
    });
    document.body.appendChild(bar);
  }
  if (isIOS() && !isStandalone()) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', showIOSHint);
    } else { showIOSHint(); }
  }
})();

document.addEventListener('DOMContentLoaded', function () {
  // Contact rule for every form: a phone number OR an email address
  // must be given — at least one, not both, not neither.
  function hasValidContact(phone, email) {
    var digits = (phone || '').replace(/\D/g, '');
    var em = (email || '').trim();
    var emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em);
    return digits.length >= 7 || emailOk;
  }
  // Installable web app: register the service worker. The install banner itself
  // is handled by the top-level beforeinstallprompt listener (see above).
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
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

  // --- Single-step sell form (buy.html): one submit = instant offer + lead to sheet ---
  (function () {
    var form = document.getElementById('sellForm');
    if (!form) { return; }
    var vinEl = document.getElementById('vin');
    var vinMsg = document.getElementById('vinMsg');
    var scanBtn = document.getElementById('vinScanBtn');
    var vinPhoto = document.getElementById('vinPhoto');
    var qYear = document.getElementById('q-year');
    var qMake = document.getElementById('q-make');
    var qModel = document.getElementById('q-model');
    var qZip = document.getElementById('q-zip');
    var qMileage = document.getElementById('q-mileage');
    var qTitle = document.getElementById('q-title');
    var qCond = document.getElementById('q-condition');
    var qPhone = document.getElementById('q-phone');
    var qEmail = document.getElementById('q-email');
    var qMsg = document.getElementById('quoteMsg');
    var qResult = document.getElementById('quoteResult');
    var qPrice = document.getElementById('quotePrice');
    var qCar = document.getElementById('quoteCar');
    var years = [];
    for (var y = 2027; y >= 1995; y--) { years.push(y); }
    qYear.innerHTML = '<option value="">Select year</option>' + years.map(function (yy) { return '<option>' + yy + '</option>'; }).join('');
    qMake.innerHTML = '<option value="">Select make</option>' + Object.keys(EST.MODELS_BY_MAKE).map(function (m) { return '<option>' + m + '</option>'; }).join('');
    function fillModels(keep) {
      var models = EST.MODELS_BY_MAKE[qMake.value] || ['Other'];
      qModel.innerHTML = '<option value="">Select model</option>' + models.map(function (m) { return '<option>' + m + '</option>'; }).join('');
      if (keep && models.indexOf(keep) >= 0) { qModel.value = keep; }
    }
    qMake.addEventListener('change', function () { fillModels(); });
    function applyVin(decoded) {
      if (!decoded) { return; }
      if (decoded.year) { qYear.value = String(decoded.year); }
      if (decoded.make) {
        qMake.value = decoded.make;
        fillModels(decoded.model);
        if (decoded.model) { qModel.value = decoded.model; }
      }
      if (vinMsg) {
        var bits = [];
        if (decoded.year) { bits.push(decoded.year); }
        if (decoded.make) { bits.push(decoded.make); }
        if (decoded.model) { bits.push(decoded.model); }
        vinMsg.textContent = bits.length ? 'VIN read: ' + bits.join(' ') + ' — check it below, then add your ZIP and phone or email.' : 'VIN entered. Pick your year, make and model below.';
        vinMsg.style.color = '#00e5ff';
      }
    }
    if (vinEl) {
      vinEl.addEventListener('input', function () {
        var v = vinEl.value.toUpperCase().replace(/[^A-HJ-NPR-Z0-9]/g, '');
        vinEl.value = v;
        if (v.length === 17) { applyVin(decodeVin(v)); }
      });
    }
    // VIN camera scan: photo -> client-side OCR (Tesseract.js) -> 17-char VIN -> auto-fill.
    if (scanBtn && vinPhoto) {
      scanBtn.addEventListener('click', function () { vinPhoto.click(); });
      vinPhoto.addEventListener('change', function () {
        var file = vinPhoto.files && vinPhoto.files[0];
        if (!file) { return; }
        scanBtn.disabled = true;
        scanBtn.textContent = 'Reading VIN…';
        if (vinMsg) { vinMsg.textContent = 'Reading the VIN from your photo…'; vinMsg.style.color = '#00e5ff'; }
        function fail(msg) {
          scanBtn.disabled = false; scanBtn.textContent = '📷 Scan VIN';
          if (vinMsg) { vinMsg.textContent = msg; vinMsg.style.color = '#ff2d2d'; }
          vinPhoto.value = '';
        }
        function loadTesseract(cb) {
          if (window.Tesseract) { return cb(); }
          var s = document.createElement('script');
          s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
          s.onload = function () { cb(); };
          s.onerror = function () { fail('Couldn\u2019t load the VIN scanner — type the VIN in, or pick your year, make and model below.'); };
          document.head.appendChild(s);
        }
        loadTesseract(function () {
          window.Tesseract.recognize(file, 'eng', { tessedit_char_whitelist: 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789' })
            .then(function (res) {
              var vin = extractVin(res.data && res.data.text);
              scanBtn.disabled = false; scanBtn.textContent = '📷 Scan VIN';
              vinPhoto.value = '';
              if (!vin) { return fail('Couldn\u2019t read the VIN from that photo — try again with the VIN plate in focus, or type the VIN in / pick your car below.'); }
              vinEl.value = vin;
              applyVin(decodeVin(vin));
            })
            .catch(function () { fail('Couldn\u2019t read the VIN from that photo — try again, or type the VIN in / pick your car below.'); });
        });
      });
    }
    function fmt(n) { return '$' + n.toLocaleString('en-US'); }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = form.querySelector('button[type="submit"]');
      if (!qYear.value || !qMake.value || !qModel.value) {
        if (qMsg) { qMsg.textContent = 'Pick the year, make and model first — or scan your VIN and we fill them in.'; qMsg.style.color = '#ff2d2d'; }
        return;
      }
      if (!qZip.value || !/^\d{5}$/.test(qZip.value.trim())) {
        if (qMsg) { qMsg.textContent = 'Enter your 5-digit ZIP code.'; qMsg.style.color = '#ff2d2d'; }
        qZip.focus(); return;
      }
      if (!hasValidContact(qPhone.value, qEmail.value)) {
        if (qMsg) { qMsg.textContent = 'Enter your phone number or email address to get your offer.'; qMsg.style.color = '#ff2d2d'; }
        qPhone.focus(); return;
      }
      // Title and Condition are OPTIONAL: left blank they default to clean title /
      // runs and drives. Title branches clean-wholesale vs salvage; Condition steps
      // the quote down via the existing running/condition multipliers (runs = full,
      // starts = 0.9 x 0.85, doesn't start = 0.8 x 0.58). Mileage is optional too —
      // if given it feeds the estimator's mileage bands; if blank, computeQuote
      // falls back to its no-mileage default.
      // Required: Year, Make, Model, ZIP, plus Phone OR Email (checked above).
      var titleVal = (qTitle && qTitle.value) || 'clean';
      var titleLabel = { clean: 'Clean title', salvage: 'Salvage title', notitle: 'No title' }[titleVal] || 'Clean title';
      var condVal = (qCond && qCond.value) || 'runs';
      var condMap = { runs: ['Good', 'runs', 'Runs and drives'], starts: ['Fair', 'starts', 'Starts but doesn\u2019t drive'], norr: ['Not Running', 'norr', 'Doesn\u2019t start or run'] };
      var condPair = condMap[condVal] || condMap.runs;
      var mileageVal = qMileage ? qMileage.value.trim() : '';
      var type = estTypeForModel(qModel.value);
      var res = computeQuote({ year: qYear.value, make: qMake.value, model: qModel.value, type: type, mileage: mileageVal, condition: condPair[0], running: condPair[1], title: titleVal });
      var carLabel = qYear.value + ' ' + qMake.value + ' ' + qModel.value;
      window._mopullQuote = { price: res.price, car: carLabel, year: qYear.value, make: qMake.value, model: qModel.value, type: type, zip: qZip.value, mileage: mileageVal, phone: qPhone.value, email: qEmail.value, vin: vinEl ? vinEl.value : '', basis: res.basis, floored: res.floored, title: titleVal, condition: condPair[0], running: condPair[1] };
      if (qMsg) { qMsg.textContent = ''; }
      if (qPrice) { qPrice.textContent = res.floored ? fmt(res.price) + ' — minimum payout' : fmt(res.price); }
      if (qCar) { qCar.textContent = carLabel + ' • ' + titleLabel + ' • ' + condPair[2] + ' • ZIP ' + qZip.value + (mileageVal ? ' • ' + Number(mileageVal).toLocaleString('en-US') + ' miles' : '') + (vinEl && vinEl.value ? ' • VIN ' + vinEl.value : ''); }
      if (qResult) { qResult.classList.remove('hidden'); qResult.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
      if (btn) { btn.disabled = true; btn.textContent = 'Sending your offer…'; }
      // Same lead, same sheet, same time: push to Google Sheets via Apps Script.
      var data = {
        type: 'Car', submittedAt: new Date().toISOString(),
        name: 'Not provided', phone: qPhone.value, email: qEmail.value,
        make: qMake.value, model: qModel.value, year: qYear.value,
        vehicle_type: type, zip: "'" + qZip.value, pickup_zip: "'" + qZip.value,
        condition: condPair[0], running: condPair[1], mileage: mileageVal, vin: vinEl ? vinEl.value : '', title: titleLabel, title_status: titleLabel,
        message: 'Instant offer quoted: $' + Number(res.price).toLocaleString('en-US') + '. Title: ' + titleLabel + '. Condition: ' + condPair[2] + '.' + (mileageVal ? ' Mileage: ' + Number(mileageVal).toLocaleString('en-US') + '.' : '') + (vinEl && vinEl.value ? ' VIN: ' + vinEl.value + '.' : ''),
        photos: [], photo_filenames: ''
      };
      if (!SHEET_URL || SHEET_URL === 'YOUR_APPS_SCRIPT_URL_HERE') {
        if (btn) { btn.disabled = false; btn.textContent = 'Get My Instant Offer →'; }
        return;
      }
      fetch(SHEET_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(data) })
        .then(function () { if (btn) { btn.disabled = false; btn.textContent = 'Get My Instant Offer →'; } })
        .catch(function () {
          if (qMsg) { qMsg.textContent = 'Offer shown above — but we couldn\u2019t send your details. Please call or text 732-874-3443.'; qMsg.style.color = '#ff2d2d'; }
          if (btn) { btn.disabled = false; btn.textContent = 'Get My Instant Offer →'; }
        });
    });
  })();

  // --- Single-step towing form (towing.html): one submit = instant offer + lead to sheet ---
  (function () {
    var form = document.getElementById('towForm');
    if (!form) { return; }
    var tType = document.getElementById('t-type');
    var tMake = document.getElementById('t-make');
    var tModel = document.getElementById('t-model');
    var tModelOther = document.getElementById('t-model-other');
    var tYear = document.getElementById('t-year');
    var tVin = document.getElementById('t-vin');
    var tPickupZip = document.getElementById('t-pickup-zip');
    var tDropZip = document.getElementById('t-drop-zip');
    var tRuns = document.getElementById('t-runs');
    var tEnclosed = document.getElementById('t-enclosed');
    var tHeavy = document.getElementById('t-heavy');
    var tPickup = document.getElementById('t-pickup');
    var tDrop = document.getElementById('t-drop');
    var tName = document.getElementById('t-name');
    var tPhone = document.getElementById('t-phone');
    var tEmail = document.getElementById('t-email');
    var tMessage = document.getElementById('t-message');
    var tMsg = form.querySelector('.form-msg');
    var tResult = document.getElementById('towResult');
    var tPrice = document.getElementById('towPrice');
    var tRoute = document.getElementById('towRoute');
    var tDetail = document.getElementById('towDetail');
    function fmt(n) { return '$' + n.toLocaleString('en-US'); }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = form.querySelector('button[type="submit"]');
      function show(text, color) { if (tMsg) { tMsg.textContent = text; tMsg.style.color = color || '#00e5ff'; } }
      if (!tType.value || !tMake.value || !tModel.value) {
        show('Pick the vehicle type, make and model first — or scan your VIN and we fill them in.', '#ff2d2d');
        return;
      }
      if (!tPickupZip.value || !/^\d{5}$/.test(tPickupZip.value.trim()) || !tDropZip.value || !/^\d{5}$/.test(tDropZip.value.trim())) {
        show('Enter both 5-digit ZIP codes — where the car is now, and where it is going.', '#ff2d2d');
        return;
      }
      if (!tName.value.trim()) { show('Enter your name.', '#ff2d2d'); tName.focus(); return; }
      if (!hasValidContact(tPhone.value, tEmail.value)) {
        show('Enter your phone number or email address to get your offer.', '#ff2d2d');
        tPhone.focus(); return;
      }
      var modelVal = (tModel.value === 'Other' && tModelOther && tModelOther.value.trim()) ? tModelOther.value.trim() : tModel.value;
      var carLabel = (tYear.value ? tYear.value + ' ' : '') + tMake.value + ' ' + modelVal;
      var res = computeTowQuote({
        pickupZip: tPickupZip.value.trim(), dropZip: tDropZip.value.trim(),
        type: tType.value, runs: !tRuns || tRuns.value !== 'norr',
        enclosed: !!tEnclosed && tEnclosed.value === 'enclosed',
        heavy: !!(tHeavy && tHeavy.checked)
      });
      window._mopullTowQuote = {
        offer: res.offer, carrier: res.carrier, miles: res.miles,
        pickupZip: tPickupZip.value.trim(), dropZip: tDropZip.value.trim(),
        car: carLabel, type: tType.value,
        runs: (!tRuns || tRuns.value !== 'norr') ? 'Runs and drives' : "Doesn't start or run",
        enclosed: (!!tEnclosed && tEnclosed.value === 'enclosed') ? 'Enclosed carrier' : 'Open carrier',
        heavy: !!(tHeavy && tHeavy.checked)
      };
      show('');
      if (tPrice) { tPrice.textContent = fmt(res.offer); }
      if (tRoute) { tRoute.textContent = tPickupZip.value.trim() + ' → ' + tDropZip.value.trim() + ' • about ' + res.miles.toLocaleString('en-US') + ' miles'; }
      if (tDetail) {
        tDetail.textContent = carLabel + ' • ' + window._mopullTowQuote.runs + ' • ' + window._mopullTowQuote.enclosed + (window._mopullTowQuote.heavy ? ' • Large / heavy vehicle' : '');
      }
      if (tResult) { tResult.classList.remove('hidden'); tResult.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
      if (btn) { btn.disabled = true; btn.textContent = 'Sending your offer…'; }
      // Same lead, same sheet, same time: push to Google Sheets via Apps Script.
      // The offer + route + distance ride along in the message AND as fields
      // (carrier average is internal only — the sheet is never customer-facing).
      var offerNote = 'Instant transport offer quoted: ' + fmt(res.offer) + '. Route ' + tPickupZip.value.trim() + ' to ' + tDropZip.value.trim() + ', about ' + res.miles.toLocaleString('en-US') + ' miles. ' + carLabel + ', ' + window._mopullTowQuote.runs + ', ' + window._mopullTowQuote.enclosed + (window._mopullTowQuote.heavy ? ', large/heavy vehicle.' : '.');
      var fd = new FormData(form);
      var data = {
        type: 'Towing', submittedAt: new Date().toISOString(),
        name: tName.value.trim(), phone: tPhone.value, email: tEmail.value,
        make: tMake.value, model: modelVal, model_other: (tModel.value === 'Other' && tModelOther) ? tModelOther.value.trim() : '',
        year: tYear.value, vehicle_type: tType.value, vin: tVin ? tVin.value : '',
        pickup_zip: "'" + tPickupZip.value.trim(), dropoff_zip: "'" + tDropZip.value.trim(),
        pickup_address: tPickup ? tPickup.value : '', dropoff_address: tDrop ? tDrop.value : '',
        route: tPickupZip.value.trim() + ' to ' + tDropZip.value.trim(),
        distance_miles: res.miles, instant_offer: res.offer, carrier_avg: res.carrier,
        message: (tMessage.value.trim() ? tMessage.value.trim() + ' ' : '') + offerNote,
        photos: [], photo_filenames: ''
      };
      var files = [];
      fd.forEach(function (v) { if (v && typeof v === 'object' && v.name !== undefined && v.size > 0) { files.push(v); } });
      var photoList = files.slice(0, MAX_PHOTOS);
      var skipped = files.length - photoList.length;
      Promise.all(photoList.map(processPhoto)).then(function (photos) {
        var good = photos.filter(function (p) { return p && p.data; });
        var total = good.reduce(function (s, p) { return s + p.data.length; }, 0);
        while (total > MAX_TOTAL_BYTES && good.length > 1) {
          var biggest = good.reduce(function (a, b) { return a.data.length > b.data.length ? a : b; });
          good.splice(good.indexOf(biggest), 1);
          total = good.reduce(function (s, p) { return s + p.data.length; }, 0);
          skipped++;
        }
        data.photos = good;
        data.photo_filenames = good.map(function (p) { return p.originalFilename; }).join(', ');
        if (skipped > 0) {
          data.photo_filenames += (data.photo_filenames ? '; ' : '') + skipped + ' photo(s) skipped (too large / too many — max ' + MAX_PHOTOS + ' photos)';
        }
        if (!SHEET_URL || SHEET_URL === 'YOUR_APPS_SCRIPT_URL_HERE') {
          if (btn) { btn.disabled = false; btn.textContent = 'Get My Instant Offer →'; }
          return;
        }
        fetch(SHEET_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(data) })
          .then(function () { if (btn) { btn.disabled = false; btn.textContent = 'Get My Instant Offer →'; } })
          .catch(function () {
            show('Offer shown above — but we couldn’t send your details. Please call or text 732-874-3443.', '#ff2d2d');
            if (btn) { btn.disabled = false; btn.textContent = 'Get My Instant Offer →'; }
          });
      });
    });
  })();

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
  // NOTE: #yardLoginForm is EXCLUDED on purpose. It carries class
  // "lead" only for the card styling, but it is NOT a lead form — it
  // needs only a yard code + PIN, never a phone number or email.
  // Its own submit handler lives in yard.html. Excluding it here stops
  // the generic phone-or-email check from hijacking the yard login
  // (bug reported 2026-12-05: "Please give us a phone number or an
  // email address…" showed on the yard login page).
  // NOTE: #signupForm is EXCLUDED the same way (Dec 9 2026, Car).
  // It carries class "lead" only for the card styling; its own submit
  // handler lives in signup.js and posts to the backend as
  // type 'yardSignup' — the generic lead handler must never touch it.
  document.querySelectorAll('form.lead:not(#quoteForm):not(#sellForm):not(#towForm):not(#yardLoginForm):not(#signupForm)').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      if (form.id === 'yardLoginForm') { return; } // belt and braces — yard login is not a lead form
      if (form.id === 'signupForm') { return; } // belt and braces — signup is not a lead form
      e.preventDefault();
      var msg = form.querySelector('.form-msg');
      var submitBtn = form.querySelector('button[type="submit"]');
      var originalBtnText = submitBtn ? submitBtn.textContent : '';
      function show(text, color) {
        if (msg) { msg.textContent = text; msg.style.color = color || '#00e5ff'; }
      }
      function done() {
        show(form.dataset.successMsg || 'Thanks! We got your request and will call or text you back fast at 732-874-3443.');
        form.reset();
        if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = originalBtnText; }
      }
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Sending…'; }

      // Collect every text field, normalised to the sheet's columns.
      var fd = new FormData(form);
      var data = {
        type: form.dataset.type || 'General',
        submittedAt: new Date().toISOString(),
        name: '', phone: '', email: '', make: '', model: '', model_other: '',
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

      // Phone or email: at least one is required so we can reach the customer back.
      if (!hasValidContact(data.phone, data.email)) {
        show('Please give us a phone number or an email address so we can reach you back.', '#ff2d2d');
        if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = originalBtnText; }
        return;
      }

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
        // Name is optional on the We Buy Cars page; phone or email is the required contact.
        if (!data.name) { data.name = 'Not provided'; }
        // Instant offer: if a quote was shown, put the price and the
        // original-parts answer in NOTES (via the message field).
        var quote = window._mopullQuote;
        if (quote && quote.price) {
          var quoteNote = 'Instant offer quoted: $' + Number(quote.price).toLocaleString('en-US') +
            '. All original parts installed: ' + (quote.originalParts || 'Not answered') + '.';
          data.message = data.message ? data.message + ' ' + quoteNote : quoteNote;
          if (quote.model && !data.model) { data.model = quote.model; }
          if (quote.type && !data.vehicle_type) { data.vehicle_type = quote.type; }
        }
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
