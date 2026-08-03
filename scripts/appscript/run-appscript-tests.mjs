#!/usr/bin/env node
// Exercises appscript/patient-vitals-dashboard/Code.gs against mocked
// Apps Script globals to prove FitCloudPro / JS Watch 7 payloads populate
// the right patient (Jackson or Jimmy) before a real Google deployment.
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

function assertEqual(actual, expected, label) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) {
    passed++;
  } else {
    failures.push(
      `${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`
    );
  }
}

function assert(condition, label) {
  if (condition) {
    passed++;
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

console.log(`\nappscript ingest tests: ${passed} passed, ${failures.length} failed`);
if (failures.length) {
  console.error('\nFailures:');
  for (const f of failures) console.error(' - ' + f);
  process.exit(1);
}
