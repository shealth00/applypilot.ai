#!/usr/bin/env node
// Exercises appscript/patient-vitals-dashboard/Code.gs against mocked Apps
// Script globals. It retains the Jackson/Jimmy FitCloudPro guarantees and
// verifies the RPM FastAPI contract without a live Google/API deployment.
//
// Usage: node scripts/appscript/run-appscript-tests.mjs

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import { createSandbox } from './gas-mocks.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');
const codePath = path.join(
  repoRoot,
  'appscript',
  'patient-vitals-dashboard',
  'Code.gs'
);

const failures = [];
let passed = 0;
let currentSuite = 'legacy';
const passedBySuite = { legacy: 0, rpm: 0 };

function assertEqual(actual, expected, label) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) {
    passed++;
    passedBySuite[currentSuite]++;
  } else {
    failures.push(
      `${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`
    );
  }
}

function assert(condition, label) {
  if (condition) {
    passed++;
    passedBySuite[currentSuite]++;
  } else {
    failures.push(label);
  }
}

function freshContext() {
  const sandbox = createSandbox();
  const context = vm.createContext(sandbox);
  const code = readFileSync(codePath, 'utf8');
  vm.runInContext(code, context, { filename: 'Code.gs' });
  return context;
}

function postEvent(payload) {
  return { postData: { contents: JSON.stringify(payload) } };
}

function vitalsRows(context) {
  const ss = context.getOrCreateSpreadsheet_();
  const sheet = ss.getSheetByName('Vitals');
  return sheet.getDataRange().getValues();
}

function configureApi(context) {
  const props = context.PropertiesService.getScriptProperties();
  props.setProperty('RPM_API_URL', 'https://rpm.example.test');
  props.setProperty('RPM_API_TOKEN', 'operator-secret');
}

// --- Test 1: default patients are Jackson and Jimmy ---
{
  const context = freshContext();
  context.ensureSetup_(true);
  const patients = context.getPatients_().map((p) => p.id);
  assertEqual(
    patients.sort(),
    ['jackson', 'jimmy'],
    'Default patients are jackson + jimmy'
  );
}

// --- Test 2: canonical payload ingests for jackson ---
{
  const context = freshContext();
  const res = context.doPost(
    postEvent({
      patient_id: 'jackson',
      heart_rate_bpm: 72,
      spo2_pct: 98,
      steps: 420,
      systolic_mmhg: 118,
      diastolic_mmhg: 76,
      source: 'apple_watch',
    })
  );
  const body = JSON.parse(res.getContent());
  assert(body.ok === true && body.ingested === 1, 'Canonical jackson payload ingest ok');
  const rows = vitalsRows(context);
  assertEqual(rows[1][1], 'jackson', 'Canonical payload row patient_id = jackson');
  assertEqual(rows[1][3], 72, 'Canonical payload heart_rate_bpm mapped');
}

// --- Test 3: FitCloudPro alias payload resolves patient via device_id (jackson-phone) ---
{
  const context = freshContext();
  const fitCloudPayload = JSON.parse(
    readFileSync(
      path.join(repoRoot, 'mobile', 'js-watch7', 'sample-fitcloudpro-payload.json'),
      'utf8'
    )
  );
  const res = context.doPost(postEvent(fitCloudPayload));
  const body = JSON.parse(res.getContent());
  assert(body.ok === true && body.ingested === 1, 'FitCloudPro alias payload ingest ok');

  const rows = vitalsRows(context);
  const row = rows[1];
  assertEqual(row[1], 'jackson', 'device_id jackson-phone resolves to patient jackson');
  assertEqual(row[3], 74, 'FitCloudPro hr -> heart_rate_bpm');
  assertEqual(row[4], 97, 'FitCloudPro bloodOxygen -> spo2_pct');
  assertEqual(row[5], 420, 'FitCloudPro stepCount -> steps');
  assertEqual(row[6], 118, 'FitCloudPro bloodPressure.systolic -> systolic_mmhg');
  assertEqual(row[7], 76, 'FitCloudPro bloodPressure.diastolic -> diastolic_mmhg');
  assertEqual(row[8], 36.6, 'FitCloudPro temperature -> skin_temp_c');
  assertEqual(row[9], 7.1, 'FitCloudPro sleep -> sleep_hours');
  assertEqual(row[10], 'FitCloudPro', 'FitCloudPro app -> source');
}

// --- Test 4: FitCloudPro alias payload resolves patient via device_id (jimmy-phone) ---
{
  const context = freshContext();
  const res = context.doPost(
    postEvent({
      device_id: 'jimmy-phone',
      hr: 81,
      bloodOxygen: 96,
      bloodPressure: { systolic: 122, diastolic: 79 },
      steps: 610,
      app: 'FitCloudPro',
    })
  );
  const body = JSON.parse(res.getContent());
  assert(body.ok === true, 'jimmy-phone alias payload ingest ok');
  const rows = vitalsRows(context);
  assertEqual(rows[1][1], 'jimmy', 'device_id jimmy-phone resolves to patient jimmy');
  assertEqual(rows[1][3], 81, 'jimmy heart_rate_bpm mapped');
}

// --- Test 5: unresolvable device_id is rejected, not silently mis-attributed ---
{
  const context = freshContext();
  const res = context.doPost(
    postEvent({ device_id: 'unknown-phone-xyz', hr: 70, app: 'FitCloudPro' })
  );
  const body = JSON.parse(res.getContent());
  assert(body.ok === false, 'Unknown device_id is rejected rather than mis-attributed');
}

// --- Test 6: DEVICE_MAP_JSON script property also resolves a device alias ---
{
  const context = freshContext();
  context.PropertiesService.getScriptProperties().setProperty(
    'DEVICE_MAP_JSON',
    JSON.stringify({ 'AA:BB:CC:DD:EE:01': 'jackson' })
  );
  const res = context.doPost(
    postEvent({ device_id: 'AA:BB:CC:DD:EE:01', hr: 66, app: 'FitCloudPro' })
  );
  const body = JSON.parse(res.getContent());
  assert(body.ok === true, 'MAC-mapped device via DEVICE_MAP_JSON ingest ok');
  const rows = vitalsRows(context);
  assertEqual(rows[1][1], 'jackson', 'MAC device map resolves to jackson');
}

// --- Test 7: batch readings ingest both patients and the dashboard groups them per patient ---
{
  const context = freshContext();
  context.doPost(
    postEvent({
      readings: [
        { patient_id: 'jackson', heart_rate_bpm: 70, spo2_pct: 98, source: 'garmin' },
        { patient_id: 'jimmy', heart_rate_bpm: 78, spo2_pct: 97, source: 'fitbit' },
      ],
    })
  );
  const dashboard = context.getDashboardData({ hours: 24 });
  const byId = Object.fromEntries(dashboard.cards.map((c) => [c.patient.id, c]));
  assert(!!byId.jackson && !!byId.jimmy, 'Dashboard has cards for both jackson and jimmy');
  assertEqual(byId.jackson.latest.heart_rate_bpm, 70, 'Jackson card shows jackson-only reading');
  assertEqual(byId.jimmy.latest.heart_rate_bpm, 78, 'Jimmy card shows jimmy-only reading');
}

currentSuite = 'rpm';

// --- Test 8: manual vital uses the authenticated FastAPI contract and caches the result ---
{
  const context = freshContext();
  configureApi(context);
  context.__urlFetch.enqueue(201, {
    event_id: 'evt-1',
    patient_id: 'patient-42',
    status: 'parsed',
    source: 'manual',
    entered_by: 'nurse-7',
    observations: [],
  });
  const result = context.recordManualVital({
    patientId: 'patient-42',
    patientName: 'Ada Patient',
    type: 'heart_rate',
    value: 72,
    unit: '/min',
    timestamp: '2026-08-03T20:00:00Z',
    enteredBy: 'nurse-7',
  });
  const call = context.__urlFetch.calls[0];
  assert(result.ok === true && result.status === 201, 'Manual vital returns successful API result');
  assertEqual(
    call.url,
    'https://rpm.example.test/v1/patients/patient-42/vitals/manual',
    'Manual vital URL matches contract'
  );
  assertEqual(call.options.method, 'post', 'Manual vital uses POST');
  assertEqual(
    call.options.headers.Authorization,
    'Bearer operator-secret',
    'Manual vital sends operator bearer token'
  );
  assertEqual(
    call.options.headers['Content-Type'],
    'application/json',
    'Manual vital sends JSON content type'
  );
  assertEqual(
    JSON.parse(call.options.payload),
    {
      type: 'heart_rate',
      value: 72,
      unit: '/min',
      timestamp: '2026-08-03T20:00:00Z',
      entered_by: 'nurse-7',
    },
    'Manual vital body matches FastAPI schema'
  );
  const cached = vitalsRows(context)[1];
  assertEqual(
    [cached[1], cached[2], cached[3], cached[10]],
    ['patient-42', 'Ada Patient', 72, 'manual'],
    'Successful manual vital is cached locally'
  );
}

// --- Test 9: consent creation and consent status use patient-scoped endpoints ---
{
  const context = freshContext();
  configureApi(context);
  context.__urlFetch
    .enqueue(201, {
      operation: 'created',
      consent: { id: 'consent-1' },
      consent_status: { program: 'ccm', status: 'active', active: true },
    })
    .enqueue(200, {
      patient_id: 'patient/with space',
      count: 1,
      current: { ccm: { status: 'active' } },
      consents: [],
    })
    .enqueue(200, {
      consent: { id: 'consent/1', revoked_at: '2026-08-03T21:00:00Z' },
      consent_status: { program: 'ccm', status: 'revoked', active: false },
    });

  const created = context.captureConsent({
    patientId: 'patient/with space',
    program: 'ccm',
    method: 'verbal',
    obtainedBy: 'nurse-7',
  });
  const status = context.getConsentStatus('patient/with space');
  const revoked = context.revokeConsent({
    patientId: 'patient/with space',
    consentId: 'consent/1',
    revokedBy: 'nurse-7',
    revokedAt: '2026-08-03T21:00:00Z',
  });
  const [postCall, getCall, revokeCall] = context.__urlFetch.calls;

  assert(created.ok && status.ok && revoked.ok, 'Consent create, status, and revoke all succeed');
  assertEqual(
    postCall.url,
    'https://rpm.example.test/v1/patients/patient%2Fwith%20space/consent',
    'Consent create URL encodes patient id'
  );
  assertEqual(postCall.options.method, 'post', 'Consent create uses POST');
  assertEqual(
    JSON.parse(postCall.options.payload),
    { program: 'ccm', method: 'verbal', obtained_by: 'nurse-7' },
    'Consent create body matches contract'
  );
  assertEqual(getCall.url, postCall.url, 'Consent status GET uses the same patient endpoint');
  assertEqual(getCall.options.method, 'get', 'Consent status uses GET');
  assert(!('payload' in getCall.options), 'Consent status GET sends no request body');
  assertEqual(
    revokeCall.url,
    'https://rpm.example.test/v1/patients/patient%2Fwith%20space/consent/consent%2F1/revoke',
    'Consent revoke URL encodes patient and consent ids'
  );
  assertEqual(revokeCall.options.method, 'post', 'Consent revoke uses POST');
  assertEqual(
    JSON.parse(revokeCall.options.payload),
    { revoked_by: 'nurse-7', revoked_at: '2026-08-03T21:00:00Z' },
    'Consent revoke body matches contract'
  );
}

// --- Test 10: CCM and BHI enrollment use the shared program endpoint ---
{
  const context = freshContext();
  configureApi(context);
  context.__urlFetch
    .enqueue(200, { patient_id: 'p-100', program: 'ccm', status: 'active' })
    .enqueue(200, { patient_id: 'p-100', program: 'bhi', status: 'active' });

  const ccm = context.enrollCcm({
    patientId: 'p-100',
    mrn: 'MRN-100',
    name: 'Patient One Hundred',
    dob: '1980-01-02',
    conditions: 'E11.9, I10',
  });
  const bhi = context.enrollBhi({
    patientId: 'p-100',
    initiatingVisitAt: '2026-08-01T14:00:00Z',
  });
  const [ccmCall, bhiCall] = context.__urlFetch.calls;

  assert(ccm.ok && bhi.ok, 'CCM and BHI enrollment both succeed');
  assertEqual(
    [ccmCall.url, bhiCall.url],
    [
      'https://rpm.example.test/v1/programs/enroll',
      'https://rpm.example.test/v1/programs/enroll',
    ],
    'CCM and BHI use the enroll endpoint'
  );
  assertEqual(
    JSON.parse(ccmCall.options.payload),
    {
      patient_id: 'p-100',
      program: 'ccm',
      mrn: 'MRN-100',
      name: 'Patient One Hundred',
      dob: '1980-01-02',
      conditions: ['E11.9', 'I10'],
    },
    'CCM enrollment body includes conditions'
  );
  assertEqual(
    JSON.parse(bhiCall.options.payload),
    {
      patient_id: 'p-100',
      program: 'bhi',
      initiating_visit_at: '2026-08-01T14:00:00Z',
    },
    'BHI enrollment body includes initiating visit only'
  );
  assertEqual(
    [ccmCall.options.method, bhiCall.options.method],
    ['post', 'post'],
    'Both enrollment calls use POST'
  );
}

// --- Test 11: configured dashboard uses the API roster, not demo constants ---
{
  const context = freshContext();
  configureApi(context);
  context.__urlFetch.enqueue(200, {
    count: 3,
    items: [
      {
        patient_id: 'alpha-1',
        name: 'Alpha',
        mrn: 'A-1',
        programs: ['rpm'],
        last_reading_at: '2026-08-03T18:00:00Z',
      },
      { patient_id: 'bravo-2', name: 'Bravo', programs: ['ccm'] },
      { patient_id: 'charlie-3', name: 'Charlie', programs: ['bhi'] },
    ],
  });
  const dashboard = context.getDashboardData({ hours: 24 });
  const ids = dashboard.patients.map((patient) => patient.id);

  assertEqual(dashboard.mode, 'api', 'Configured dashboard identifies API mode');
  assertEqual(ids, ['alpha-1', 'bravo-2', 'charlie-3'], 'Dashboard uses every API roster item');
  assert(!ids.includes('jackson') && !ids.includes('jimmy'), 'API roster is not hardcoded to demos');
  assertEqual(
    context.__urlFetch.calls[0].url,
    'https://rpm.example.test/v1/roster',
    'Dashboard loads GET /v1/roster'
  );
}

// --- Test 12: unset API URL retains explicit Jackson/Jimmy demo fallback ---
{
  const context = freshContext();
  const dashboard = context.getDashboardData({ hours: 24 });
  assertEqual(dashboard.mode, 'demo', 'Unset API URL identifies demo mode');
  assertEqual(
    dashboard.patients.map((patient) => patient.id).sort(),
    ['jackson', 'jimmy'],
    'Demo fallback still seeds Jackson and Jimmy'
  );
  assertEqual(context.__urlFetch.calls.length, 0, 'Demo fallback makes no network call');
}

// --- Test 13: combined patient status calls consent, RPM, CCM, and BHI lookups ---
{
  const context = freshContext();
  configureApi(context);
  context.__urlFetch
    .enqueue(200, { current: {} })
    .enqueue(200, { patient_id: 'p-9', consent_status: { status: 'active' } })
    .enqueue(200, { patient_id: 'p-9', consent_status: { status: 'active' } })
    .enqueue(200, { patient_id: 'p-9', consent_status: { status: 'missing' } });
  const result = context.getPatientConsoleStatus({ patientId: 'p-9', month: '2026-08' });

  assert(
    result.consent.ok && result.rpm.ok && result.ccm.ok && result.bhi.ok,
    'Combined patient status returns all four API results'
  );
  assertEqual(
    context.__urlFetch.calls.map((call) => call.url),
    [
      'https://rpm.example.test/v1/patients/p-9/consent',
      'https://rpm.example.test/v1/billing/status?patient_id=p-9&month=2026-08',
      'https://rpm.example.test/v1/ccm/status?patient_id=p-9&month=2026-08',
      'https://rpm.example.test/v1/bhi/status?patient_id=p-9&month=2026-08',
    ],
    'Combined patient status calls exact contract URLs'
  );
  assert(
    context.__urlFetch.calls.every((call) => call.options.method === 'get'),
    'Combined status lookups all use GET'
  );
}

// --- Test 14: API validation errors are returned to the UI cleanly ---
{
  const context = freshContext();
  configureApi(context);
  context.__urlFetch.enqueue(422, { detail: 'expires_at must be after obtained_at' });
  const result = context.captureConsent({
    patientId: 'p-10',
    program: 'ccm',
    method: 'written',
    obtainedBy: 'nurse-8',
  });
  assertEqual(
    { ok: result.ok, status: result.status, error: result.error },
    {
      ok: false,
      status: 422,
      error: 'RPM API returned 422: expires_at must be after obtained_at',
    },
    'FastAPI error detail is surfaced as a clean UI result'
  );
}

// --- Test 15: bulk import processes multiple rows, each independent, mixed program/consent/vital ---
{
  const context = freshContext();
  configureApi(context);
  // Row 1: enroll only. Row 2: enroll + consent + heart_rate. Row 3: enroll + blood_pressure ("120/80").
  context.__urlFetch
    .enqueue(200, { patient_id: 'bulk-1', program: 'rpm', status: 'active', conditions: [] })
    .enqueue(200, { patient_id: 'bulk-2', program: 'ccm', status: 'active', conditions: [] })
    .enqueue(201, { operation: 'created', consent: { id: 'c-2' }, consent_status: { status: 'active' } })
    .enqueue(201, { event_id: 'e-2', observations: [] })
    .enqueue(200, { patient_id: 'bulk-3', program: 'rpm', status: 'active', conditions: [] })
    .enqueue(201, { event_id: 'e-3', observations: [] });

  const rows = [
    { __sheetRow__: 2, patient_id: 'bulk-1', program: 'rpm' },
    {
      __sheetRow__: 3,
      patient_id: 'bulk-2',
      program: 'ccm',
      consent_method: 'verbal',
      consent_obtained_by: 'Nurse Bulk',
      vital_type: 'heart_rate',
      vital_value: 70,
      vital_unit: '/min',
      entered_by: 'Nurse Bulk',
    },
    {
      __sheetRow__: 4,
      patient_id: 'bulk-3',
      program: 'rpm',
      vital_type: 'blood_pressure',
      vital_value: '120/80',
      vital_unit: 'mm[Hg]',
      entered_by: 'Nurse Bulk',
    },
  ];

  const summary = context.runBulkImportFromRows_(rows);
  assertEqual(summary.ok, 3, 'All three bulk rows succeed independently');
  assertEqual(summary.withErrors, 0, 'No row-level errors in the clean batch');
  assertEqual(
    summary.rows.map((r) => r.status),
    ['ok', 'ok', 'ok'],
    'Each row reports ok status'
  );

  const bpCall = context.__urlFetch.calls[5];
  assertEqual(
    JSON.parse(bpCall.options.payload).value,
    { systolic: 120, diastolic: 80 },
    'blood_pressure "120/80" shorthand parses into systolic/diastolic'
  );
}

// --- Test 16: one bad row does not block the rest of the batch, and errors are captured per-row ---
{
  const context = freshContext();
  configureApi(context);
  context.__urlFetch
    .enqueue(200, { patient_id: 'bulk-ok', program: 'rpm', status: 'active', conditions: [] })
    .enqueue(422, { detail: 'invalid program' })
    .enqueue(200, { patient_id: 'bulk-ok-2', program: 'rpm', status: 'active', conditions: [] });

  const rows = [
    { __sheetRow__: 2, patient_id: 'bulk-ok', program: 'rpm' },
    { __sheetRow__: 3, patient_id: 'bulk-bad', program: 'not-a-real-program' },
    { __sheetRow__: 4, patient_id: 'bulk-ok-2', program: 'rpm' },
  ];

  const summary = context.runBulkImportFromRows_(rows);
  assertEqual(summary.ok, 2, 'Two good rows still succeed despite one bad row');
  assertEqual(summary.withErrors, 1, 'Exactly one row is flagged with an error');
  assert(
    summary.rows[1].status.indexOf('enroll:') === 0,
    'Bad row status is prefixed with the failing step name'
  );
  assert(
    summary.rows[0].status === 'ok' && summary.rows[2].status === 'ok',
    'Sibling rows are unaffected by the bad row'
  );
}

// --- Test 17: rows missing patient_id are skipped without calling the API ---
{
  const context = freshContext();
  configureApi(context);
  const rows = [{ __sheetRow__: 2, patient_id: '', program: 'rpm' }];
  const summary = context.runBulkImportFromRows_(rows);
  assertEqual(context.__urlFetch.calls.length, 0, 'No API call made for a row with no patient_id');
  assertEqual(summary.rows[0].status, 'skipped: missing patient_id', 'Missing patient_id row is clearly skipped');
}

// --- Test 18: sheetRowsAsObjects_ maps a mock sheet's rows using real (non-contiguous) sheet row numbers ---
{
  const context = freshContext();
  const ss = context.SpreadsheetApp.create('Bulk Import Test');
  const sheet = ss.insertSheet('Bulk Import');
  sheet.appendRow(context.BULK_IMPORT_HEADERS);
  sheet.appendRow(['bulk-a', '', '', '', 'rpm', '', '', '', '', '', '', '', '']);
  sheet.appendRow(['', '', '', '', '', '', '', '', '', '', '', '', '']); // blank row, must not desync row numbers
  sheet.appendRow(['bulk-b', '', '', '', 'rpm', '', '', '', '', '', '', '', '']);

  const rows = context.sheetRowsAsObjects_(sheet, context.BULK_IMPORT_HEADERS);
  assertEqual(rows.length, 2, 'Blank row is excluded from parsed rows');
  assertEqual(
    rows.map((r) => [r.patient_id, r.__sheetRow__]),
    [
      ['bulk-a', 2],
      ['bulk-b', 4],
    ],
    'Real sheet row numbers survive a gap caused by a blank row'
  );
}

console.log(
  `\nappscript tests: ${passed} passed, ${failures.length} failed ` +
    `(${passedBySuite.legacy} legacy + ${passedBySuite.rpm} RPM console)`
);
if (failures.length) {
  console.error('\nFailures:');
  for (const f of failures) console.error(' - ' + f);
  process.exit(1);
}
