// Minimal in-memory mocks for the Google Apps Script globals used by
// appscript/patient-vitals-dashboard/Code.gs, so the ingest/normalize logic
// can be exercised with plain Node instead of a real Apps Script deployment.

export class MockSheet {
  constructor() {
    this.rows = [];
  }

  appendRow(row) {
    this.rows.push(row.slice());
  }

  getLastRow() {
    return this.rows.length;
  }

  getRange(row, col, numRows, numCols) {
    return {
      clearContent: () => {
        for (let r = row - 1; r < row - 1 + numRows; r++) {
          for (let c = col - 1; c < col - 1 + numCols; c++) {
            if (this.rows[r]) this.rows[r][c] = '';
          }
        }
      },
    };
  }

  getDataRange() {
    return { getValues: () => this.rows.map((r) => r.slice()) };
  }
}

export class MockSpreadsheet {
  constructor(name) {
    this.name = name;
    this.id = `mock-${name}-${Math.random().toString(36).slice(2, 8)}`;
    this.sheets = new Map();
  }

  getId() {
    return this.id;
  }

  getSheetByName(name) {
    return this.sheets.get(name) || null;
  }

  insertSheet(name) {
    const sheet = new MockSheet();
    this.sheets.set(name, sheet);
    return sheet;
  }

  getSheets() {
    return Array.from(this.sheets.values());
  }

  deleteSheet(sheet) {
    for (const [k, v] of this.sheets.entries()) {
      if (v === sheet) this.sheets.delete(k);
    }
  }
}

export function createSandbox() {
  const scriptProps = new Map();
  const registry = new Map(); // spreadsheet id -> MockSpreadsheet

  const PropertiesService = {
    getScriptProperties() {
      return {
        getProperty: (k) => (scriptProps.has(k) ? scriptProps.get(k) : null),
        setProperty: (k, v) => scriptProps.set(k, v),
      };
    },
  };

  const SpreadsheetApp = {
    // Standalone web app deployment has no "active" spreadsheet.
    getActiveSpreadsheet() {
      throw new Error('No active spreadsheet in standalone/mock context');
    },
    create(name) {
      const ss = new MockSpreadsheet(name);
      registry.set(ss.getId(), ss);
      return ss;
    },
    openById(id) {
      const ss = registry.get(id);
      if (!ss) throw new Error('Unknown spreadsheet id: ' + id);
      return ss;
    },
    getUi() {
      return {
        alert: () => {},
        createMenu: () => ({
          addItem: () => this,
          addToUi: () => {},
        }),
        showModalDialog: () => {},
      };
    },
  };

  function createTextOutput(text) {
    const out = { _text: text, mimeType: null };
    out.setMimeType = (m) => {
      out.mimeType = m;
      return out;
    };
    out.getContent = () => out._text;
    return out;
  }

  const ContentService = {
    MimeType: { JSON: 'application/json' },
    createTextOutput,
  };

  const HtmlService = {
    createTemplateFromFile: () => ({
      evaluate: () => ({
        setTitle: () => ({ setXFrameOptionsMode: () => ({ addMetaTag: () => ({}) }) }),
      }),
    }),
    createHtmlOutputFromFile: () => ({ getContent: () => '' }),
    XFrameOptionsMode: { ALLOWALL: 'ALLOWALL' },
  };

  return {
    PropertiesService,
    SpreadsheetApp,
    ContentService,
    HtmlService,
    console,
    Date,
    JSON,
    Math,
    Number,
    String,
    Array,
    Object,
    isNaN,
    // expose for test-side inspection
    __registry: registry,
    __scriptProps: scriptProps,
  };
}
