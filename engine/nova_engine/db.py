"""SQLite storage. One file per user, WAL mode, schema migrations by version."""

from __future__ import annotations

import json
import sqlite3
import threading
from datetime import UTC, datetime
from pathlib import Path

SCHEMA = [
    # v1
    """
    CREATE TABLE users (
        id TEXT PRIMARY KEY, provider TEXT NOT NULL, email TEXT, name TEXT,
        created_at TEXT NOT NULL, last_login TEXT NOT NULL
    );
    CREATE TABLE accounts (
        id TEXT PRIMARY KEY, broker TEXT NOT NULL, label TEXT NOT NULL, base_ccy TEXT NOT NULL DEFAULT 'USD',
        kind TEXT NOT NULL CHECK (kind IN ('paper','live')), tradable INTEGER NOT NULL DEFAULT 1,
        connection_id TEXT, created_at TEXT NOT NULL
    );
    CREATE TABLE connections (
        id TEXT PRIMARY KEY, broker TEXT NOT NULL, method TEXT NOT NULL, keychain_ref TEXT,
        expires_at TEXT, last_ok TEXT, last_error TEXT, config TEXT NOT NULL DEFAULT '{}'
    );
    CREATE TABLE positions (
        account_id TEXT NOT NULL, symbol TEXT NOT NULL, qty REAL NOT NULL, avg_cost REAL NOT NULL,
        last REAL NOT NULL, sector TEXT, as_of TEXT NOT NULL, PRIMARY KEY (account_id, symbol)
    );
    CREATE TABLE transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT, account_id TEXT NOT NULL, ts TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('trade','dividend','fee','deposit','withdrawal','fx')),
        symbol TEXT, qty REAL, price REAL, amount REAL NOT NULL, ccy TEXT NOT NULL DEFAULT 'USD',
        source TEXT NOT NULL, source_id TEXT, UNIQUE (source, source_id)
    );
    CREATE TABLE nav_daily (
        date TEXT PRIMARY KEY, value REAL NOT NULL, units REAL NOT NULL, nav_per_unit REAL NOT NULL,
        net_flow REAL NOT NULL DEFAULT 0, benchmark REAL
    );
    CREATE TABLE calls (
        id TEXT PRIMARY KEY, created_at TEXT NOT NULL, symbol TEXT NOT NULL,
        side TEXT NOT NULL CHECK (side IN ('buy','sell','trim')), entry REAL NOT NULL, stop REAL NOT NULL,
        target REAL, qty REAL NOT NULL, reasons TEXT NOT NULL DEFAULT '[]', strategy TEXT,
        status TEXT NOT NULL DEFAULT 'new', outcome REAL
    );
    CREATE TABLE orders (
        id TEXT PRIMARY KEY, call_id TEXT, account_id TEXT NOT NULL, symbol TEXT NOT NULL, side TEXT NOT NULL,
        qty REAL NOT NULL, type TEXT NOT NULL DEFAULT 'limit', limit_price REAL, stop REAL,
        state TEXT NOT NULL DEFAULT 'draft', broker_order_id TEXT, reject_reason TEXT, checks TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE TABLE limits (
        version INTEGER PRIMARY KEY AUTOINCREMENT, position_pct REAL NOT NULL, risk_pct REAL NOT NULL,
        open_risk_pct REAL NOT NULL, daily_loss_pct REAL NOT NULL, dd_halt_pct REAL NOT NULL, created_at TEXT NOT NULL
    );
    CREATE TABLE notifications (
        id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL,
        body TEXT NOT NULL, read INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE alerts (
        id INTEGER PRIMARY KEY AUTOINCREMENT, symbol TEXT NOT NULL, op TEXT NOT NULL, price REAL NOT NULL,
        active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL
    );
    CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE audit_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL,
        payload TEXT NOT NULL
    );
    CREATE TRIGGER audit_no_update BEFORE UPDATE ON audit_log BEGIN SELECT RAISE(ABORT, 'audit_log is append-only'); END;
    CREATE TRIGGER audit_no_delete BEFORE DELETE ON audit_log BEGIN SELECT RAISE(ABORT, 'audit_log is append-only'); END;
    """,
    # v2: a second benchmark (Nasdaq 100) next to SPY
    "ALTER TABLE nav_daily ADD COLUMN bench_qqq REAL;",
    # v3: four safety limits. The two that stay keep the user's own numbers; the old history is kept in limits_v1.
    """
    ALTER TABLE limits RENAME TO limits_v1;
    CREATE TABLE limits (
        version INTEGER PRIMARY KEY AUTOINCREMENT, position_pct REAL NOT NULL, sector_pct REAL NOT NULL,
        stop_pct REAL NOT NULL, dd_halt_pct REAL NOT NULL, created_at TEXT NOT NULL
    );
    INSERT INTO limits (position_pct, sector_pct, stop_pct, dd_halt_pct, created_at)
        SELECT position_pct, 25.0, 10.0, dd_halt_pct, created_at FROM limits_v1 ORDER BY version DESC LIMIT 1;
    """,
]


def now() -> str:
    return datetime.now(UTC).isoformat(timespec="seconds")


class DB:
    def __init__(self, path: str | Path):
        self.path = str(path)
        if self.path != ":memory:":
            Path(self.path).parent.mkdir(parents=True, exist_ok=True)
        self.conn = sqlite3.connect(self.path, check_same_thread=False, isolation_level=None)
        self.conn.row_factory = sqlite3.Row
        self.lock = threading.RLock()
        self.conn.execute("PRAGMA journal_mode=WAL")
        self.conn.execute("PRAGMA foreign_keys=ON")
        self.migrate()

    def migrate(self) -> None:
        with self.lock:
            ver = self.conn.execute("PRAGMA user_version").fetchone()[0]
            for i, sql in enumerate(SCHEMA[ver:], start=ver + 1):
                self.conn.executescript("BEGIN;" + sql + f"PRAGMA user_version={i};COMMIT;")

    def q(self, sql: str, args: tuple | dict = ()) -> list[dict]:
        with self.lock:
            return [dict(r) for r in self.conn.execute(sql, args).fetchall()]

    def one(self, sql: str, args: tuple | dict = ()) -> dict | None:
        rows = self.q(sql, args)
        return rows[0] if rows else None

    def x(self, sql: str, args: tuple | dict = ()) -> int:
        with self.lock:
            cur = self.conn.execute(sql, args)
            return cur.lastrowid or cur.rowcount

    def audit(self, actor: str, action: str, payload: dict) -> None:
        self.x(
            "INSERT INTO audit_log (ts, actor, action, payload) VALUES (?,?,?,?)",
            (now(), actor, action, json.dumps(payload, default=str)),
        )

    def setting(self, key: str, default=None):
        row = self.one("SELECT value FROM settings WHERE key=?", (key,))
        return json.loads(row["value"]) if row else default

    def set_setting(self, key: str, value) -> None:
        self.x(
            "INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
            (key, json.dumps(value)),
        )
