// In-memory mocks for the Google Apps Script globals used by Code.gs, including
// a queueable/recordable UrlFetchApp fake for API-contract tests.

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
      getValues: () => {
        const values = [];
        for (let r = row - 1; r < row - 1 + numRows; r++) {
          const outputRow = [];
          for (let c = col - 1; c < col - 1 + numCols; c++) {
            outputRow.push(this.rows[r]?.[c] ?? '');
          }
          values.push(outputRow);
        }
        return values;
      },
      setValues: (values) => {
        for (let r = 0; r < numRows; r++) {
          const targetRow = row - 1 + r;
          if (!this.rows[targetRow]) this.rows[targetRow] = [];
          for (let c = 0; c < numCols; c++) {
            this.rows[targetRow][col - 1 + c] = values[r][c];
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

export class MockUrlFetchApp {
  constructor() {
    this.calls = [];
    this.responses = [];
  }

  enqueue(responseCode, body) {
    this.responses.push({ responseCode, body });
    return this;
  }

  fetch(url, options = {}) {
    this.calls.push({
      url,
      options: {
        ...options,
        headers: options.headers ? { ...options.headers } : undefined,
      },
    });
    if (!this.responses.length) {
      throw new Error(`No queued UrlFetchApp response for ${url}`);
    }
    const queued = this.responses.shift();
    const content =
      typeof queued.body === 'string' ? queued.body : JSON.stringify(queued.body ?? null);
    return {
      getResponseCode: () => queued.responseCode,
      getContentText: () => content,
    };
  }
}

export function createSandbox() {
  const scriptProps = new Map();
  const registry = new Map(); // spreadsheet id -> MockSpreadsheet
  const UrlFetchApp = new MockUrlFetchApp();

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
      const menu = {
        addItem: () => menu,
        addToUi: () => {},
      };
      return {
        alert: () => {},
        createMenu: () => menu,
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

  function createHtmlOutput(content = '') {
    const output = {
      addMetaTag: () => output,
      getContent: () => content,
      setHeight: () => output,
      setTitle: () => output,
      setWidth: () => output,
      setXFrameOptionsMode: () => output,
    };
    return output;
  }

  const HtmlService = {
    createTemplateFromFile: () => ({
      evaluate: () => createHtmlOutput(),
    }),
    createHtmlOutput,
    createHtmlOutputFromFile: () => createHtmlOutput(),
    XFrameOptionsMode: { ALLOWALL: 'ALLOWALL' },
  };

  return {
    PropertiesService,
    SpreadsheetApp,
    ContentService,
    HtmlService,
    UrlFetchApp,
    console,
    Date,
    JSON,
    Math,
    Number,
    String,
    Array,
    Object,
    isNaN,
    isFinite,
    encodeURIComponent,
    // expose for test-side inspection
    __registry: registry,
    __scriptProps: scriptProps,
    __urlFetch: UrlFetchApp,
  };
}
