/**
 * RPM staff console — Google Apps Script
 *
 * When RPM_API_URL is configured, the FastAPI RPM service is authoritative for
 * the patient roster, manual vitals, program enrollment, consent, and billing
 * status. The local workbook remains a lightweight vitals cache.
 *
 * When RPM_API_URL is unset, the standalone Jackson/Jimmy demo remains active.
 */

var PATIENTS_SHEET = 'Patients';
var VITALS_SHEET = 'Vitals';
var SCRIPT_PROP_KEY = 'SPREADSHEET_ID';
var RPM_API_URL_PROP = 'RPM_API_URL';
var RPM_API_TOKEN_PROP = 'RPM_API_TOKEN';

// Demo/fallback patients only. They are not used as the API-backed roster.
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
  'weight_value',
  'weight_unit',
  'glucose_value',
  'glucose_unit',
];

/**
 * Web app entry — serves the patient dashboard.
 */
function doGet(e) {
  var template = HtmlService.createTemplateFromFile('Dashboard');
  template.title = 'RPM Staff Console';
  return template
    .evaluate()
    .setTitle('RPM Staff Console')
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
  var patientFilter = String(options.patientId || '').trim();

  var rosterResult = getConsolePatients_();
  var patients = rosterResult.patients;
  var vitals = getRecentVitals_(hours, patientFilter);

  var cards = patients.map(function (p) {
    if (patientFilter && !patientIdsEqual_(p.id, patientFilter)) return null;
    var rows = vitals.filter(function (v) {
      return patientIdsEqual_(v.patient_id, p.id);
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
    mode: rosterResult.mode,
    rosterError: rosterResult.error || null,
  };
}

// --- FastAPI RPM client and dashboard actions ---

function getRpmConfig_() {
  var props = PropertiesService.getScriptProperties();
  var url = String(props.getProperty(RPM_API_URL_PROP) || '').trim();
  while (url.charAt(url.length - 1) === '/') {
    url = url.slice(0, -1);
  }
  return {
    url: url,
    token: String(props.getProperty(RPM_API_TOKEN_PROP) || '').trim(),
  };
}

function isRpmApiConfigured_() {
  return !!getRpmConfig_().url;
}

function rpmApiRequest_(path, method, body) {
  var config = getRpmConfig_();
  if (!config.url) {
    return {
      ok: false,
      status: 0,
      error: 'RPM API is not configured. Set the RPM_API_URL Script Property.',
    };
  }

  var headers = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
  if (config.token) {
    headers.Authorization = 'Bearer ' + config.token;
  }

  var options = {
    method: String(method || 'GET').toLowerCase(),
    headers: headers,
    muteHttpExceptions: true,
  };
  if (body !== undefined && body !== null) {
    options.payload = JSON.stringify(body);
    options.contentType = 'application/json';
  }

  try {
    var response = UrlFetchApp.fetch(config.url + path, options);
    var status = response.getResponseCode();
    var text = response.getContentText() || '';
    var data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch (parseError) {
        data = { message: text };
      }
    }
    if (status >= 200 && status < 300) {
      return { ok: true, status: status, data: data };
    }
    return {
      ok: false,
      status: status,
      error: formatApiError_(data, status),
      data: data,
    };
  } catch (err) {
    console.error('RPM API request failed', err);
    return {
      ok: false,
      status: 0,
      error:
        'Could not reach the RPM API. Verify RPM_API_URL and the public HTTPS deployment.',
    };
  }
}

function formatApiError_(data, status) {
  var detail = data && data.detail;
  if (Array.isArray(detail)) {
    detail = detail.map(function (item) {
      return item && item.msg ? item.msg : String(item);
    }).join('; ');
  } else if (detail && typeof detail === 'object') {
    detail = detail.message || JSON.stringify(detail);
  }
  detail = detail || (data && data.message) || 'Unexpected response';
  return 'RPM API returned ' + status + ': ' + detail;
}

function getRpmRoster_() {
  return rpmApiRequest_('/v1/roster', 'GET');
}

function getConsolePatients_() {
  if (!isRpmApiConfigured_()) {
    return { mode: 'demo', patients: getPatients_(), error: null };
  }
  var result = getRpmRoster_();
  if (!result.ok) {
    return { mode: 'api', patients: [], error: result.error };
  }
  var items = result.data && Array.isArray(result.data.items) ? result.data.items : [];
  return {
    mode: 'api',
    error: null,
    patients: items.map(function (item) {
      var programs = Array.isArray(item.programs) ? item.programs : [];
      var notes = programs.length ? 'Programs: ' + programs.join(', ').toUpperCase() : 'No active programs';
      if (item.transmission_gap) notes += ' · transmission gap';
      return {
        id: String(item.patient_id),
        name: String(item.name || item.patient_id),
        mrn: String(item.mrn || ''),
        dob: '',
        notes: notes,
        programs: programs,
        open_alerts: Number(item.open_alerts || 0),
        critical_open: Number(item.critical_open || 0),
        transmission_gap: !!item.transmission_gap,
        last_reading_at: item.last_reading_at || null,
      };
    }),
  };
}

function recordManualVital(request) {
  request = request || {};
  var patientId = requiredText_(request.patientId || request.patient_id, 'patientId');
  var type = requiredText_(request.type, 'type');
  var value;
  if (type === 'blood_pressure') {
    var bp = request.value || {};
    value = {
      systolic: requiredPositiveNumber_(bp.systolic, 'systolic'),
      diastolic: requiredPositiveNumber_(bp.diastolic, 'diastolic'),
    };
  } else {
    value = requiredPositiveNumber_(request.value, 'value');
  }
  var body = {
    type: type,
    value: value,
    unit: requiredText_(request.unit, 'unit'),
    timestamp: request.timestamp || new Date().toISOString(),
    entered_by: requiredText_(request.enteredBy || request.entered_by, 'enteredBy'),
  };
  if (!isRpmApiConfigured_()) {
    if (patientId !== 'jackson' && patientId !== 'jimmy') {
      return {
        ok: false,
        status: 0,
        error: 'Demo mode manual entry is limited to Jackson and Jimmy.',
      };
    }
    cacheManualVital_(patientId, request.patientName || patientId, body);
    return {
      ok: true,
      status: 200,
      data: {
        patient_id: patientId,
        status: 'cached',
        source: 'manual',
        entered_by: body.entered_by,
        demo: true,
      },
    };
  }
  var result = rpmApiRequest_(
    '/v1/patients/' + encodeURIComponent(patientId) + '/vitals/manual',
    'POST',
    body
  );
  if (result.ok) {
    try {
      cacheManualVital_(patientId, request.patientName || patientId, body);
    } catch (cacheError) {
      console.error('Manual vital saved to FastAPI but local cache write failed', cacheError);
      result.cacheWarning =
        'Reading saved to FastAPI, but the local Sheet cache could not be updated.';
    }
  }
  return result;
}

function captureConsent(request) {
  request = request || {};
  var patientId = requiredText_(request.patientId || request.patient_id, 'patientId');
  var body = {
    program: requiredText_(request.program, 'program'),
    method: requiredText_(request.method, 'method'),
    obtained_by: requiredText_(request.obtainedBy || request.obtained_by, 'obtainedBy'),
  };
  copyIfPresent_(body, 'obtained_at', request.obtainedAt || request.obtained_at);
  copyIfPresent_(body, 'expires_at', request.expiresAt || request.expires_at);
  copyIfPresent_(body, 'revoked_at', request.revokedAt || request.revoked_at);
  return rpmApiRequest_(
    '/v1/patients/' + encodeURIComponent(patientId) + '/consent',
    'POST',
    body
  );
}

function getConsentStatus(patientId) {
  patientId = typeof patientId === 'object' ? patientId.patientId || patientId.patient_id : patientId;
  patientId = requiredText_(patientId, 'patientId');
  return rpmApiRequest_(
    '/v1/patients/' + encodeURIComponent(patientId) + '/consent',
    'GET'
  );
}

function revokeConsent(request) {
  request = request || {};
  var patientId = requiredText_(request.patientId || request.patient_id, 'patientId');
  var consentId = requiredText_(request.consentId || request.consent_id, 'consentId');
  var body = {
    revoked_by: requiredText_(request.revokedBy || request.revoked_by, 'revokedBy'),
  };
  copyIfPresent_(body, 'revoked_at', request.revokedAt || request.revoked_at);
  return rpmApiRequest_(
    '/v1/patients/' +
      encodeURIComponent(patientId) +
      '/consent/' +
      encodeURIComponent(consentId) +
      '/revoke',
    'POST',
    body
  );
}

function enrollCcm(request) {
  return enrollProgram_(request, 'ccm');
}

function enrollBhi(request) {
  return enrollProgram_(request, 'bhi');
}

function enrollProgram_(request, program) {
  request = request || {};
  var body = {
    patient_id: requiredText_(request.patientId || request.patient_id, 'patientId'),
    program: program,
  };
  copyIfPresent_(body, 'mrn', request.mrn);
  copyIfPresent_(body, 'name', request.name);
  copyIfPresent_(body, 'dob', request.dob);
  if (program === 'ccm') {
    var conditions = request.conditions;
    if (typeof conditions === 'string') {
      conditions = conditions.split(',').map(function (condition) {
        return condition.trim();
      }).filter(Boolean);
    }
    if (conditions && conditions.length) body.conditions = conditions;
  }
  if (program === 'bhi') {
    copyIfPresent_(
      body,
      'initiating_visit_at',
      request.initiatingVisitAt || request.initiating_visit_at
    );
  }
  return rpmApiRequest_('/v1/programs/enroll', 'POST', body);
}

function getCcmStatus(request) {
  return getProgramStatus_('/v1/ccm/status', request);
}

function getBhiStatus(request) {
  return getProgramStatus_('/v1/bhi/status', request);
}

function getBillingStatus(request) {
  return getProgramStatus_('/v1/billing/status', request);
}

function getProgramStatus_(path, request) {
  request = request || {};
  var patientId = requiredText_(request.patientId || request.patient_id, 'patientId');
  var month = requiredText_(request.month, 'month');
  return rpmApiRequest_(
    path + '?patient_id=' + encodeURIComponent(patientId) + '&month=' + encodeURIComponent(month),
    'GET'
  );
}

function getPatientConsoleStatus(request) {
  request = request || {};
  var patientId = requiredText_(request.patientId || request.patient_id, 'patientId');
  var month = request.month || currentMonth_();
  return {
    patientId: patientId,
    month: month,
    consent: getConsentStatus(patientId),
    rpm: getBillingStatus({ patientId: patientId, month: month }),
    ccm: getCcmStatus({ patientId: patientId, month: month }),
    bhi: getBhiStatus({ patientId: patientId, month: month }),
  };
}

function currentMonth_() {
  return new Date().toISOString().slice(0, 7);
}

function copyIfPresent_(target, key, value) {
  if (value !== undefined && value !== null && value !== '') target[key] = value;
}

function requiredText_(value, field) {
  var text = String(value == null ? '' : value).trim();
  if (!text) throw new Error(field + ' is required');
  return text;
}

function requiredPositiveNumber_(value, field) {
  var number = Number(value);
  if (!isFinite(number) || number <= 0) throw new Error(field + ' must be greater than 0');
  return number;
}

function cacheManualVital_(patientId, patientName, body) {
  ensureSetup_();
  var reading = {
    patient_id: patientId,
    timestamp: body.timestamp,
    source: 'manual',
    patient_name: patientName,
  };
  if (body.type === 'heart_rate') reading.heart_rate_bpm = body.value;
  if (body.type === 'spo2') reading.spo2_pct = body.value;
  if (body.type === 'blood_pressure') {
    reading.systolic_mmhg = body.value.systolic;
    reading.diastolic_mmhg = body.value.diastolic;
  }
  if (body.type === 'weight') {
    reading.weight_value = body.value;
    reading.weight_unit = body.unit;
  }
  if (body.type === 'glucose') {
    reading.glucose_value = body.value;
    reading.glucose_unit = body.unit;
  }
  appendCachedReading_(reading);
}

/**
 * Manual / menu ingest for testing from the spreadsheet UI.
 */
function ingestSampleWatchBatch() {
  if (isRpmApiConfigured_()) {
    SpreadsheetApp.getUi().alert(
      'Demo seeding is disabled while RPM_API_URL is configured.'
    );
    return;
  }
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
  SpreadsheetApp.getUi().alert(
    'Ingested ' + samples.length + ' demo watch readings for Jackson & Jimmy.'
  );
}

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('RPM Staff Console')
    .addItem('1. Setup local cache/demo sheets', 'setupWorkbook')
    .addItem('2. Seed Jackson/Jimmy demo vitals', 'ingestSampleWatchBatch')
    .addItem('3. Open staff console URL helper', 'showWebAppUrlHelp')
    .addItem('4. Setup Bulk Import sheet', 'setupBulkImportSheet')
    .addItem('5. Run Bulk Import from sheet', 'runBulkImportFromSheet')
    .addToUi();
}

// --- Bulk import (spreadsheet -> RPM API), alternative to CSV upload ---
//
// Rather than a multipart CSV POST (finicky from Apps Script), staff fill a
// "Bulk Import" sheet and each row is pushed through the SAME per-patient
// endpoints the console UI already uses (enroll, consent, manual vital) via
// rpmApiRequest_. One row can enroll a patient, capture consent, AND record
// an initial vital in a single pass. Every row is independent — one bad row
// does not stop the rest, and results are written back into a `status`
// column so staff can see exactly what happened per row.

var BULK_IMPORT_SHEET = 'Bulk Import';

var BULK_IMPORT_HEADERS = [
  'patient_id',
  'mrn',
  'name',
  'dob',
  'program', // rpm | ccm | bhi (blank = skip enrollment for this row)
  'conditions', // ccm only, comma-separated: HTN,COPD,HF
  'consent_method', // verbal | written | electronic (blank = skip consent for this row)
  'consent_obtained_by',
  'vital_type', // heart_rate | spo2 | blood_pressure | weight | glucose (blank = skip vital)
  'vital_value', // number, or "120/80" for blood_pressure
  'vital_unit',
  'entered_by',
  'status', // written back after each run: ok / per-step errors
];

function setupBulkImportSheet() {
  var ss = getOrCreateSpreadsheet_();
  var sheet = ss.getSheetByName(BULK_IMPORT_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(BULK_IMPORT_SHEET);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(BULK_IMPORT_HEADERS);
    sheet.appendRow([
      'patient-example-001',
      'MRN-001',
      'Example Patient',
      '1970-01-01',
      'ccm',
      'HTN,COPD',
      'verbal',
      'Nurse Example',
      'heart_rate',
      '72',
      '/min',
      'Nurse Example',
      '',
    ]);
  }
  SpreadsheetApp.getUi().alert(
    'Bulk Import sheet is ready. Fill one row per patient/action, then run ' +
      '"5. Run Bulk Import from sheet". Leave program/consent_method/vital_type ' +
      'blank on a row to skip that step for that patient.'
  );
}

/**
 * Reads every data row in the Bulk Import sheet and pushes each one through
 * enrollProgram_ / captureConsent / recordManualVital against the real RPM
 * API (or demo cache if RPM_API_URL is unset). Returns a summary and writes
 * a per-row status back into the sheet's `status` column.
 */
function runBulkImportFromSheet() {
  var ss = getOrCreateSpreadsheet_();
  var sheet = ss.getSheetByName(BULK_IMPORT_SHEET);
  if (!sheet) {
    SpreadsheetApp.getUi().alert('Run "4. Setup Bulk Import sheet" first.');
    return null;
  }
  var summary = runBulkImportFromRows_(sheetRowsAsObjects_(sheet, BULK_IMPORT_HEADERS));
  writeBulkImportStatuses_(sheet, summary.rows);
  SpreadsheetApp.getUi().alert(
    'Bulk import complete: ' +
      summary.ok +
      ' row(s) fully ok, ' +
      summary.withErrors +
      ' row(s) had at least one error. See the status column.'
  );
  return summary;
}

/**
 * Core bulk logic, separated from Sheet I/O so it can be unit tested without
 * a real spreadsheet: given an array of row objects (matching
 * BULK_IMPORT_HEADERS keys), runs enroll/consent/manual-vital per row against
 * whatever rpmApiRequest_ resolves to (real API or demo/mock), and returns a
 * structured summary. Never throws — every row's failure is captured inline
 * so one bad row can never block the rest of the batch.
 */
function runBulkImportFromRows_(rows) {
  var results = [];
  var ok = 0;
  var withErrors = 0;

  rows.forEach(function (row) {
    var patientId = String(row.patient_id || '').trim();
    var sheetRow = row.__sheetRow__;
    var steps = {};
    var rowErrors = [];

    if (!patientId) {
      results.push({ row: sheetRow, patient_id: '', steps: {}, status: 'skipped: missing patient_id' });
      return;
    }

    if (row.program) {
      var enrollResult = safeStep_(function () {
        return enrollProgram_(
          {
            patientId: patientId,
            mrn: row.mrn,
            name: row.name,
            dob: row.dob,
            conditions: row.conditions,
          },
          String(row.program).toLowerCase().trim()
        );
      });
      steps.enroll = enrollResult;
      if (!enrollResult.ok) rowErrors.push('enroll: ' + enrollResult.error);
    }

    if (row.consent_method) {
      var consentResult = safeStep_(function () {
        return captureConsent({
          patientId: patientId,
          program: row.program || 'rpm',
          method: row.consent_method,
          obtainedBy: row.consent_obtained_by || row.entered_by,
        });
      });
      steps.consent = consentResult;
      if (!consentResult.ok) rowErrors.push('consent: ' + consentResult.error);
    }

    if (row.vital_type) {
      var vitalResult = safeStep_(function () {
        return recordManualVital({
          patientId: patientId,
          type: row.vital_type,
          value: parseVitalValue_(row.vital_type, row.vital_value),
          unit: row.vital_unit,
          enteredBy: row.entered_by || row.consent_obtained_by,
        });
      });
      steps.vital = vitalResult;
      if (!vitalResult.ok) rowErrors.push('vital: ' + vitalResult.error);
    }

    var status = rowErrors.length ? rowErrors.join(' | ') : 'ok';
    if (rowErrors.length) {
      withErrors++;
    } else {
      ok++;
    }
    results.push({ row: sheetRow, patient_id: patientId, steps: steps, status: status });
  });

  return { ok: ok, withErrors: withErrors, rows: results };
}

function parseVitalValue_(type, rawValue) {
  if (String(type).trim() === 'blood_pressure' && typeof rawValue === 'string' && rawValue.indexOf('/') !== -1) {
    var parts = rawValue.split('/');
    return { systolic: Number(parts[0]), diastolic: Number(parts[1]) };
  }
  return rawValue;
}

function safeStep_(fn) {
  try {
    return fn();
  } catch (err) {
    return { ok: false, status: 0, error: String(err && err.message ? err.message : err) };
  }
}

function sheetRowsAsObjects_(sheet, headers) {
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];
  var headerRow = values[0].map(function (h) {
    return String(h || '').trim().toLowerCase();
  });
  var out = [];
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var hasData = row.some(function (cell) {
      return String(cell || '').trim() !== '';
    });
    if (!hasData) continue;
    var obj = { __sheetRow__: r + 1 }; // 1-based sheet row number, for accurate status write-back
    headers.forEach(function (key) {
      var col = headerRow.indexOf(key);
      obj[key] = col === -1 ? '' : row[col];
    });
    out.push(obj);
  }
  return out;
}

function writeBulkImportStatuses_(sheet, rowResults) {
  var values = sheet.getDataRange().getValues();
  var headerRow = values[0].map(function (h) {
    return String(h || '').trim().toLowerCase();
  });
  var statusCol = headerRow.indexOf('status');
  if (statusCol === -1) return;
  rowResults.forEach(function (result) {
    if (!result.row || result.row < 2 || result.row > values.length) return;
    sheet.getRange(result.row, statusCol + 1).setValue(result.status);
  });
}

function setupWorkbook() {
  ensureSetup_(true);
  SpreadsheetApp.getUi().alert(
    'Local cache sheets are ready. Configure RPM_API_URL for the all-patient console.'
  );
}

function showWebAppUrlHelp() {
  var html = HtmlService.createHtmlOutput(
    '<p>Deploy: <b>Deploy → New deployment → Web app</b>.</p>' +
      '<p>Execute as: <b>Me</b>. Restrict access to authorized staff.</p>' +
      '<p>Set <b>RPM_API_URL</b> and <b>RPM_API_TOKEN</b> in Script Properties, then open the web app URL.</p>'
  )
    .setWidth(420)
    .setHeight(160);
  SpreadsheetApp.getUi().showModalDialog(html, 'Deploy web app');
}

// --- Internal helpers ---

function ensureSetup_(forcePatients) {
  var ss = getOrCreateSpreadsheet_();
  var demoMode = !isRpmApiConfigured_();
  var patients = ss.getSheetByName(PATIENTS_SHEET);
  if (!patients) {
    patients = ss.insertSheet(PATIENTS_SHEET);
    patients.appendRow(['id', 'name', 'dob', 'notes']);
    forcePatients = demoMode;
  }
  if (demoMode && (forcePatients || patients.getLastRow() < 2)) {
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
  } else {
    // Preserve row positions while extending older cache sheets for weight/glucose.
    vitals.getRange(1, 1, 1, VITALS_HEADERS.length).setValues([VITALS_HEADERS]);
  }

  var devices = ss.getSheetByName('Devices');
  if (!devices) {
    devices = ss.insertSheet('Devices');
    devices.appendRow(['device_id', 'patient_id', 'label', 'notes']);
    if (demoMode) {
      devices.appendRow(['jackson-phone', 'jackson', 'Jackson phone + JS Watch 7', 'FitCloudPro / bridge APK']);
      devices.appendRow(['jimmy-phone', 'jimmy', 'Jimmy phone + JS Watch 7', 'FitCloudPro / bridge APK']);
    }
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
  var created = SpreadsheetApp.create('RPM Staff Console Cache');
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
    if (patientFilter && !patientIdsEqual_(patientId, patientFilter)) continue;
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
      weight_value: numOrNull_(r[11]),
      weight_unit: String(r[12] || ''),
      glucose_value: numOrNull_(r[13]),
      glucose_unit: String(r[14] || ''),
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
  reading = normalizeWatchPayload_(reading);

  var patientId = String(reading.patient_id || '')
    .toLowerCase()
    .trim();
  if (!patientId) {
    throw new Error('patient_id is required (or map device_id in Devices sheet / DEVICE_MAP_JSON)');
  }
  if (!isRpmApiConfigured_() && patientId !== 'jackson' && patientId !== 'jimmy') {
    throw new Error(
      'Demo mode patient_id must be "jackson" or "jimmy" (or map device_id in Devices sheet / DEVICE_MAP_JSON)'
    );
  }
  var patients = getPatients_();
  var match = patients.filter(function (p) {
    return p.id === patientId;
  })[0];
  var name = match ? match.name : patientId;

  var ts = reading.timestamp ? parseTimestamp_(reading.timestamp) : new Date();
  if (!ts) ts = new Date();

  return appendCachedReading_({
    patient_id: patientId,
    patient_name: name,
    timestamp: ts.toISOString(),
    heart_rate_bpm: reading.heart_rate_bpm,
    spo2_pct: reading.spo2_pct,
    steps: reading.steps,
    systolic_mmhg: reading.systolic_mmhg,
    diastolic_mmhg: reading.diastolic_mmhg,
    skin_temp_c: reading.skin_temp_c,
    sleep_hours: reading.sleep_hours,
    source: reading.source || 'js_watch7',
  });
}

function appendCachedReading_(reading) {
  var ts = reading.timestamp ? parseTimestamp_(reading.timestamp) : new Date();
  if (!ts) ts = new Date();
  var patientId = String(reading.patient_id || '').trim();
  var row = [
    ts.toISOString(),
    patientId,
    String(reading.patient_name || patientId),
    numOrBlank_(reading.heart_rate_bpm),
    numOrBlank_(reading.spo2_pct),
    numOrBlank_(reading.steps),
    numOrBlank_(reading.systolic_mmhg),
    numOrBlank_(reading.diastolic_mmhg),
    numOrBlank_(reading.skin_temp_c),
    numOrBlank_(reading.sleep_hours),
    String(reading.source || 'js_watch7'),
    numOrBlank_(reading.weight_value),
    String(reading.weight_unit || ''),
    numOrBlank_(reading.glucose_value),
    String(reading.glucose_unit || ''),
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

function patientIdsEqual_(left, right) {
  return String(left || '').toLowerCase() === String(right || '').toLowerCase();
}

/**
 * Normalize FitCloudPro / JS Watch 7 companion APK field names into our schema.
 * Also resolves patient_id from Devices sheet when only device_id is present.
 */
function normalizeWatchPayload_(raw) {
  var r = raw || {};
  var nested = r.data || r.health || r.vitals || r.payload || {};
  var merged = {};
  Object.keys(nested).forEach(function (k) {
    merged[k] = nested[k];
  });
  Object.keys(r).forEach(function (k) {
    merged[k] = r[k];
  });

  var bp = merged.blood_pressure || merged.bloodPressure || merged.bp;
  var systolic = firstNum_(
    merged.systolic_mmhg,
    merged.systolic,
    merged.sbp,
    typeof bp === 'object' ? bp && bp.systolic : null,
    typeof bp === 'string' ? String(bp).split('/')[0] : null
  );
  var diastolic = firstNum_(
    merged.diastolic_mmhg,
    merged.diastolic,
    merged.dbp,
    typeof bp === 'object' ? bp && bp.diastolic : null,
    typeof bp === 'string' ? String(bp).split('/')[1] : null
  );

  var patientId = String(
    merged.patient_id || merged.patientId || merged.patient || ''
  )
    .toLowerCase()
    .trim();
  if (!patientId) {
    patientId = resolvePatientFromDevice_(
      merged.device_id || merged.deviceId || merged.mac || merged.imei || merged.phone_id
    );
  }

  return {
    patient_id: patientId,
    timestamp:
      merged.timestamp ||
      merged.time ||
      merged.ts ||
      merged.measureTime ||
      merged.dateTime ||
      null,
    heart_rate_bpm: firstNum_(
      merged.heart_rate_bpm,
      merged.heartRate,
      merged.heart_rate,
      merged.hr,
      merged.hrm
    ),
    spo2_pct: firstNum_(
      merged.spo2_pct,
      merged.spo2,
      merged.bloodOxygen,
      merged.blood_oxygen,
      merged.oxygen,
      merged.SpO2
    ),
    steps: firstNum_(merged.steps, merged.step, merged.stepCount, merged.pedometer),
    systolic_mmhg: systolic,
    diastolic_mmhg: diastolic,
    skin_temp_c: firstNum_(
      merged.skin_temp_c,
      merged.skinTemp,
      merged.temperature,
      merged.temp,
      merged.bodyTemp
    ),
    sleep_hours: firstNum_(
      merged.sleep_hours,
      merged.sleepHours,
      merged.sleep,
      merged.sleepDuration
    ),
    source: String(
      merged.source || merged.app || merged.client || 'js_watch7'
    ),
  };
}

function resolvePatientFromDevice_(deviceKey) {
  if (!deviceKey) return '';
  var key = String(deviceKey).toLowerCase().trim();
  var map = getDeviceMap_();
  return map[key] || '';
}

function getDeviceMap_() {
  var map = {};
  // Script properties: DEVICE_MAP_JSON={"aa:bb":"jackson","phone-jimmy":"jimmy"}
  try {
    var raw = PropertiesService.getScriptProperties().getProperty('DEVICE_MAP_JSON');
    if (raw) {
      var parsed = JSON.parse(raw);
      Object.keys(parsed).forEach(function (k) {
        map[String(k).toLowerCase()] = String(parsed[k]).toLowerCase();
      });
    }
  } catch (e) {
    // ignore bad JSON
  }

  var ss = getOrCreateSpreadsheet_();
  var sheet = ss.getSheetByName('Devices');
  if (!sheet) return map;
  var values = sheet.getDataRange().getValues();
  for (var i = 1; i < values.length; i++) {
    var deviceId = String(values[i][0] || '')
      .toLowerCase()
      .trim();
    var patientId = String(values[i][1] || '')
      .toLowerCase()
      .trim();
    if (deviceId && patientId) map[deviceId] = patientId;
  }
  return map;
}

function firstNum_() {
  for (var i = 0; i < arguments.length; i++) {
    var v = arguments[i];
    if (v === '' || v == null) continue;
    var n = Number(v);
    if (!isNaN(n)) return n;
  }
  return null;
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
    alerts.push({ level: 'ok', message: 'Latest cached vitals within dashboard thresholds' });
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
