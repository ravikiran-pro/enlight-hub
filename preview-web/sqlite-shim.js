// Browser-preview stand-in for expo-sqlite. Used only when RETURN_WEB_PREVIEW=1 (see metro.config.js).
// Backed by sql.js (pure JavaScript build), so no WebAssembly file or worker is needed. Data lives in memory
// and is lost on reload. The app's own code is unchanged: it imports expo-sqlite as usual.
const React = require('react');
const initSqlJs = require('sql.js/dist/sql-asm.js');

const SQLiteContext = React.createContext(null);
let sqlPromise = null;

function loadSql() {
  if (!sqlPromise) sqlPromise = initSqlJs();
  return sqlPromise;
}

function wrap(raw) {
  const all = (sql, params = []) => {
    const stmt = raw.prepare(sql);
    try {
      stmt.bind(params);
      const rows = [];
      while (stmt.step()) rows.push(stmt.getAsObject());
      return rows;
    } finally {
      stmt.free();
    }
  };
  return {
    execAsync: async (sql) => {
      raw.exec(sql);
    },
    runAsync: async (sql, params = []) => {
      raw.run(sql, params);
      return { changes: raw.getRowsModified(), lastInsertRowId: all('SELECT last_insert_rowid() AS id')[0].id };
    },
    getAllAsync: async (sql, params = []) => all(sql, params),
    getFirstAsync: async (sql, params = []) => all(sql, params)[0] ?? null,
    withTransactionAsync: async (task) => {
      raw.exec('BEGIN');
      try {
        await task();
        raw.exec('COMMIT');
      } catch (error) {
        raw.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

function SQLiteProvider({ databaseName, onInit, children }) {
  const [db, setDb] = React.useState(null);
  React.useEffect(() => {
    let alive = true;
    loadSql().then(async (SQL) => {
      const handle = wrap(new SQL.Database());
      if (onInit) await onInit(handle);
      if (alive) setDb(handle);
    });
    return () => {
      alive = false;
    };
  }, [databaseName, onInit]);
  if (!db) return null;
  return React.createElement(SQLiteContext.Provider, { value: db }, children);
}

function useSQLiteContext() {
  const db = React.useContext(SQLiteContext);
  if (!db) throw new Error('useSQLiteContext must be used inside SQLiteProvider');
  return db;
}

module.exports = { SQLiteProvider, useSQLiteContext };
