/**
 * Patient Vitals Watch Dashboard — Google Apps Script
 * Patients: Jackson, Jimmy
 *
 * Sheets used (created by Setup):
 *   - Patients: id, name, dob, notes
 *   - Vitals: timestamp, patient_id, patient_name, heart_rate_bpm,
 *             spo2_pct, steps, systolic_mmhg, diastolic_mmhg,
 *             skin_temp_c, sleep_hours, source
 */

var PATIENTS_SHEET = 'Patients';
var VITALS_SHEET = 'Vitals';
var SCRIPT_PROP_KEY = 'SPREADSHEET_ID';

var DEFAULT_PATIENTS = [
  { id: 'jackson', name: 'Jackson', dob: '1988-04-12', notes: 'Watch linked — primary' },
  { id: 'jimmy', name: 'Jimmy', dob: '1992-09-03', notes: 'Watch linked — secondary' },
];

var VITALS_HEADERS = [
  'timestamp',
  'patient_id',
  'patient_name',
  'heart_rate_bpm',
  'spo2_pct',
  'steps',
  'systolic_mmhg',
  'diastolic_mmhg',
  'skin_temp_c',
  'sleep_hours',
  'source',
];

/**
 * Web app entry — serves the patient dashboard.
 */
function doGet(e) {
  var template = HtmlService.createTemplateFromFile('Dashboard');
  template.title = 'Patient Vitals Dashboard';
  return template
    .evaluate()
    .setTitle('Patient Vitals — Jackson & Jimmy')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * Ingest endpoint for watch / device POST payloads.
 *
 * Expected JSON body (single reading or array):
 * {
 *   "patient_id": "jackson" | "jimmy",
 *   "heart_rate_bpm": 72,
 *   "spo2_pct": 98,
 *   "steps": 4200,
 *   "systolic_mmhg": 118,
 *   "diastolic_mmhg": 76,
 *   "skin_temp_c": 36.5,
 *   "sleep_hours": 7.2,
 *   "source": "apple_watch" | "garmin" | "fitbit" | "manual",
 *   "timestamp": "2026-08-03T18:00:00Z"  // optional, defaults to now
 * }
 */
function doPost(e) {
  try {
    ensureSetup_();
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var payload = JSON.parse(raw);
    var readings = Array.isArray(payload) ? payload : (payload.readings || [payload]);
    var results = [];
    for (var i = 0; i < readings.length; i++) {
      results.push(ingestReading_(readings[i]));
    }
    return jsonResponse_({ ok: true, ingested: results.length, results: results });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) }, 400);
  }
}

/**
 * Called from the HTML dashboard via google.script.run.
 */
function getDashboardData(options) {
  ensureSetup_();
  options = options || {};
  var hours = Number(options.hours) || 24;
  var patientFilter = (options.patientId || '').toLowerCase().trim();

  var patients = getPatients_();
  var vitals = getRecentVitals_(hours, patientFilter);

  var cards = patients.map(function (p) {
    if (patientFilter && p.id !== patientFilter) return null;
    var rows = vitals.filter(function (v) {
      return v.patient_id === p.id;
    });
    var latest = rows.length ? rows[0] : null;
    return {
      patient: p,
      latest: latest,
      series: rows.slice().reverse(),
      alerts: buildAlerts_(latest),
    };
  }).filter(Boolean);

  return {
    generatedAt: new Date().toISOString(),
    hours: hours,
    patients: patients,
    cards: cards,
  };
}

/**
 * Manual / menu ingest for testing from the spreadsheet UI.
 */
function ingestSampleWatchBatch() {
  ensureSetup_();
  var now = new Date();
  var samples = [];
  DEFAULT_PATIENTS.forEach(function (p) {
    for (var h = 0; h < 12; h++) {
      var t = new Date(now.getTime() - h * 60 * 60 * 1000);
      samples.push({
        patient_id: p.id,
        heart_rate_bpm: randomBetween_(58, 105),
        spo2_pct: randomBetween_(95, 100),
        steps: Math.floor(randomBetween_(80, 900)),
        systolic_mmhg: Math.floor(randomBetween_(108, 138)),
        diastolic_mmhg: Math.floor(randomBetween_(68, 88)),
        skin_temp_c: Math.round(randomBetween_(36.1, 37.2) * 10) / 10,
        sleep_hours: h === 0 ? Math.round(randomBetween_(5.5, 8.5) * 10) / 10 : '',
        source: 'watch_sim',
        timestamp: t.toISOString(),
      });
    }
  });
  samples.forEach(ingestReading_);
  SpreadsheetApp.getUi().alert('Ingested ' + samples.length + ' sample watch readings for Jackson & Jimmy.');
}

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Vitals Dashboard')
    .addItem('1. Setup sheets (Jackson & Jimmy)', 'setupWorkbook')
    .addItem('2. Ingest sample watch batch', 'ingestSampleWatchBatch')
    .addItem('3. Open dashboard URL helper', 'showWebAppUrlHelp')
    .addToUi();
}

function setupWorkbook() {
  ensureSetup_(true);
  SpreadsheetApp.getUi().alert('Patients + Vitals sheets are ready for Jackson and Jimmy.');
}

function showWebAppUrlHelp() {
  var html = HtmlService.createHtmlOutput(
    '<p>Deploy: <b>Deploy → New deployment → Web app</b>.</p>' +
      '<p>Execute as: <b>Me</b>. Who has access: choose as needed.</p>' +
      '<p>POST watch JSON to the web app URL. Open the same URL in a browser for the dashboard.</p>'
  )
    .setWidth(420)
    .setHeight(160);
  SpreadsheetApp.getUi().showModalDialog(html, 'Deploy web app');
}

// --- Internal helpers ---

function ensureSetup_(forcePatients) {
  var ss = getOrCreateSpreadsheet_();
  var patients = ss.getSheetByName(PATIENTS_SHEET);
  if (!patients) {
    patients = ss.insertSheet(PATIENTS_SHEET);
    patients.appendRow(['id', 'name', 'dob', 'notes']);
    forcePatients = true;
  }
  if (forcePatients || patients.getLastRow() < 2) {
    if (patients.getLastRow() > 1) {
      patients.getRange(2, 1, patients.getLastRow() - 1, 4).clearContent();
    }
    DEFAULT_PATIENTS.forEach(function (p) {
      patients.appendRow([p.id, p.name, p.dob, p.notes]);
    });
  }

  var vitals = ss.getSheetByName(VITALS_SHEET);
  if (!vitals) {
    vitals = ss.insertSheet(VITALS_SHEET);
    vitals.appendRow(VITALS_HEADERS);
  } else if (vitals.getLastRow() === 0) {
    vitals.appendRow(VITALS_HEADERS);
  }

  // Drop default Sheet1 if empty and unused
  var sheet1 = ss.getSheetByName('Sheet1');
  if (sheet1 && ss.getSheets().length > 1 && sheet1.getLastRow() === 0) {
    ss.deleteSheet(sheet1);
  }
  return ss;
}

function getOrCreateSpreadsheet_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty(SCRIPT_PROP_KEY);
  if (id) {
    try {
      return SpreadsheetApp.openById(id);
    } catch (e) {
      // fall through and create
    }
  }
  // Prefer active spreadsheet when installed as a bound script
  try {
    var active = SpreadsheetApp.getActiveSpreadsheet();
    if (active) {
      props.setProperty(SCRIPT_PROP_KEY, active.getId());
      return active;
    }
  } catch (e2) {
    // standalone web app — create a dedicated workbook
  }
  var created = SpreadsheetApp.create('Patient Vitals — Jackson & Jimmy');
  props.setProperty(SCRIPT_PROP_KEY, created.getId());
  return created;
}

function getPatients_() {
  var ss = getOrCreateSpreadsheet_();
  var sheet = ss.getSheetByName(PATIENTS_SHEET);
  var values = sheet.getDataRange().getValues();
  var out = [];
  for (var i = 1; i < values.length; i++) {
    var row = values[i];
    if (!row[0]) continue;
    out.push({
      id: String(row[0]).toLowerCase(),
      name: String(row[1] || row[0]),
      dob: String(row[2] || ''),
      notes: String(row[3] || ''),
    });
  }
  return out;
}

function getRecentVitals_(hours, patientFilter) {
  var ss = getOrCreateSpreadsheet_();
  var sheet = ss.getSheetByName(VITALS_SHEET);
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];

  var cutoff = new Date(Date.now() - hours * 60 * 60 * 1000);
  var rows = [];
  for (var i = 1; i < values.length; i++) {
    var r = values[i];
    var ts = parseTimestamp_(r[0]);
    if (!ts || ts < cutoff) continue;
    var patientId = String(r[1] || '').toLowerCase();
    if (patientFilter && patientId !== patientFilter) continue;
    rows.push({
      timestamp: ts.toISOString(),
      patient_id: patientId,
      patient_name: String(r[2] || ''),
      heart_rate_bpm: numOrNull_(r[3]),
      spo2_pct: numOrNull_(r[4]),
      steps: numOrNull_(r[5]),
      systolic_mmhg: numOrNull_(r[6]),
      diastolic_mmhg: numOrNull_(r[7]),
      skin_temp_c: numOrNull_(r[8]),
      sleep_hours: numOrNull_(r[9]),
      source: String(r[10] || ''),
    });
  }
  rows.sort(function (a, b) {
    return a.timestamp < b.timestamp ? 1 : -1;
  });
  return rows;
}

function ingestReading_(reading) {
  if (!reading || typeof reading !== 'object') {
    throw new Error('Reading must be an object');
  }
  var patientId = String(reading.patient_id || reading.patientId || '')
    .toLowerCase()
    .trim();
  if (patientId !== 'jackson' && patientId !== 'jimmy') {
    throw new Error('patient_id must be "jackson" or "jimmy"');
  }
  var patients = getPatients_();
  var match = patients.filter(function (p) {
    return p.id === patientId;
  })[0];
  var name = match ? match.name : patientId;

  var ts = reading.timestamp ? parseTimestamp_(reading.timestamp) : new Date();
  if (!ts) ts = new Date();

  var row = [
    ts.toISOString(),
    patientId,
    name,
    numOrBlank_(reading.heart_rate_bpm != null ? reading.heart_rate_bpm : reading.heartRate),
    numOrBlank_(reading.spo2_pct != null ? reading.spo2_pct : reading.spo2),
    numOrBlank_(reading.steps),
    numOrBlank_(reading.systolic_mmhg != null ? reading.systolic_mmhg : reading.systolic),
    numOrBlank_(reading.diastolic_mmhg != null ? reading.diastolic_mmhg : reading.diastolic),
    numOrBlank_(reading.skin_temp_c != null ? reading.skin_temp_c : reading.skinTemp),
    numOrBlank_(reading.sleep_hours != null ? reading.sleep_hours : reading.sleepHours),
    String(reading.source || 'watch'),
  ];

  var ss = getOrCreateSpreadsheet_();
  ss.getSheetByName(VITALS_SHEET).appendRow(row);

  return {
    patient_id: patientId,
    timestamp: row[0],
    heart_rate_bpm: row[3],
    spo2_pct: row[4],
  };
}

function buildAlerts_(latest) {
  var alerts = [];
  if (!latest) {
    alerts.push({ level: 'info', message: 'No vitals in the selected window' });
    return alerts;
  }
  if (latest.heart_rate_bpm != null && (latest.heart_rate_bpm < 50 || latest.heart_rate_bpm > 120)) {
    alerts.push({ level: 'warn', message: 'Heart rate out of range: ' + latest.heart_rate_bpm + ' bpm' });
  }
  if (latest.spo2_pct != null && latest.spo2_pct < 94) {
    alerts.push({ level: 'critical', message: 'Low SpO₂: ' + latest.spo2_pct + '%' });
  }
  if (latest.systolic_mmhg != null && latest.systolic_mmhg >= 140) {
    alerts.push({ level: 'warn', message: 'Elevated systolic BP: ' + latest.systolic_mmhg });
  }
  if (!alerts.length) {
    alerts.push({ level: 'ok', message: 'Latest vitals within watch thresholds' });
  }
  return alerts;
}

function parseTimestamp_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) return value;
  if (typeof value === 'number') return new Date(value);
  if (typeof value === 'string' && value) {
    var d = new Date(value);
    if (!isNaN(d.getTime())) return d;
  }
  return null;
}

function numOrNull_(v) {
  if (v === '' || v == null) return null;
  var n = Number(v);
  return isNaN(n) ? null : n;
}

function numOrBlank_(v) {
  if (v === '' || v == null) return '';
  var n = Number(v);
  return isNaN(n) ? '' : n;
}

function randomBetween_(min, max) {
  return min + Math.random() * (max - min);
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj, null, 2)).setMimeType(
    ContentService.MimeType.JSON
  );
}

/**
 * Include HTML partials if needed later.
 */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}
