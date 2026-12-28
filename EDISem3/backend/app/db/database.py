from contextlib import contextmanager
import sqlite3
from typing import Iterator

from app.core.config import settings


@contextmanager
def get_connection() -> Iterator[sqlite3.Connection]:
    settings.database_path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(settings.database_path, timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    try:
        with connection:
            yield connection
    finally:
        connection.close()


def initialize_database() -> None:
    with get_connection() as connection:
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
              id TEXT PRIMARY KEY,
              name TEXT NOT NULL,
              email TEXT NOT NULL UNIQUE COLLATE NOCASE,
              organization TEXT NOT NULL DEFAULT '',
              avatar_url TEXT NOT NULL DEFAULT '',
              token_version INTEGER NOT NULL DEFAULT 1,
              password_hash TEXT NOT NULL,
              created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
            );
            CREATE TABLE IF NOT EXISTS google_accounts (
              subject TEXT PRIMARY KEY,
              user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE
            );
            CREATE TABLE IF NOT EXISTS user_settings (
              user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
              risk_threshold REAL NOT NULL DEFAULT 0.25,
              auto_select_modified INTEGER NOT NULL DEFAULT 1,
              include_downstream_tests INTEGER NOT NULL DEFAULT 1,
              email_notifications INTEGER NOT NULL DEFAULT 0,
              notification_email TEXT NOT NULL DEFAULT '',
              n8n_webhook_enabled INTEGER NOT NULL DEFAULT 0,
              n8n_webhook_url TEXT NOT NULL DEFAULT '',
              smtp_host TEXT NOT NULL DEFAULT '',
              smtp_port INTEGER NOT NULL DEFAULT 587,
              smtp_username TEXT NOT NULL DEFAULT '',
              smtp_password_enc TEXT NOT NULL DEFAULT '',
              smtp_from_email TEXT NOT NULL DEFAULT '',
              smtp_use_tls INTEGER NOT NULL DEFAULT 1,
              theme_mode TEXT NOT NULL DEFAULT 'light' CHECK(theme_mode IN ('light','dark','system')),
              updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
            );
            CREATE TABLE IF NOT EXISTS revoked_sessions (
              digest TEXT PRIMARY KEY, expires INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS revoked_expiry ON revoked_sessions(expires);
            CREATE TABLE IF NOT EXISTS consumed_oauth_states (
              digest TEXT PRIMARY KEY, expires INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS consumed_oauth_expiry ON consumed_oauth_states(expires);
            CREATE TABLE IF NOT EXISTS projects (
              id TEXT PRIMARY KEY,
              user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
              name TEXT NOT NULL,
              description TEXT,
              source_type TEXT NOT NULL CHECK(source_type IN ('github_oauth','github_url','local_upload','local_git')),
              repo_url TEXT,
              default_branch TEXT,
              base_ref TEXT NOT NULL,
              target_ref TEXT NOT NULL,
              language TEXT NOT NULL DEFAULT 'TypeScript',
              status TEXT NOT NULL DEFAULT 'ready',
              files_count INTEGER NOT NULL DEFAULT 0,
              storage_path TEXT,
              metadata_json TEXT NOT NULL DEFAULT '{}',
              created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
              updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
            );
            CREATE INDEX IF NOT EXISTS projects_user_created ON projects(user_id, created_at DESC);
            CREATE TABLE IF NOT EXISTS github_accounts (
              github_id TEXT PRIMARY KEY,
              user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE
            );
            CREATE TABLE IF NOT EXISTS github_tokens (
              user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
              github_login TEXT NOT NULL,
              github_avatar_url TEXT NOT NULL DEFAULT '',
              access_token TEXT NOT NULL,
              refresh_token TEXT NOT NULL DEFAULT '',
              expires_at INTEGER,
              refresh_expires_at INTEGER,
              needs_reconnect INTEGER NOT NULL DEFAULT 0,
              scope TEXT NOT NULL DEFAULT '',
              updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
            );
            """
        )
        _migrate_project_source_types(connection)
        _ensure_column(connection, "users", "avatar_url", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(connection, "users", "token_version", "INTEGER NOT NULL DEFAULT 1")
        _ensure_column(connection, "github_tokens", "refresh_token", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(connection, "github_tokens", "expires_at", "INTEGER")
        _ensure_column(connection, "github_tokens", "refresh_expires_at", "INTEGER")
        _ensure_column(connection, "github_tokens", "needs_reconnect", "INTEGER NOT NULL DEFAULT 0")
        _ensure_column(connection, "user_settings", "smtp_host", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(connection, "user_settings", "smtp_port", "INTEGER NOT NULL DEFAULT 587")
        _ensure_column(connection, "user_settings", "smtp_username", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(connection, "user_settings", "smtp_password_enc", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(connection, "user_settings", "smtp_from_email", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(connection, "user_settings", "smtp_use_tls", "INTEGER NOT NULL DEFAULT 1")


def _ensure_column(connection: sqlite3.Connection, table: str, column: str, ddl: str) -> None:
    cols = {row["name"] for row in connection.execute(f"PRAGMA table_info({table})").fetchall()}
    if column not in cols:
        connection.execute(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}")


def _migrate_project_source_types(connection: sqlite3.Connection) -> None:
    """Rebuild the projects table once to allow locally tracked Git repositories."""
    row = connection.execute(
        "SELECT sql FROM sqlite_master WHERE type='table' AND name='projects'"
    ).fetchone()
    if not row or "'local_git'" in (row["sql"] or ""):
        return

    connection.executescript(
        """
        CREATE TABLE projects_migrated (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          description TEXT,
          source_type TEXT NOT NULL CHECK(source_type IN ('github_oauth','github_url','local_upload','local_git')),
          repo_url TEXT,
          default_branch TEXT,
          base_ref TEXT NOT NULL,
          target_ref TEXT NOT NULL,
          language TEXT NOT NULL DEFAULT 'TypeScript',
          status TEXT NOT NULL DEFAULT 'ready',
          files_count INTEGER NOT NULL DEFAULT 0,
          storage_path TEXT,
          metadata_json TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
          updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
        );
        INSERT INTO projects_migrated
          (id,user_id,name,description,source_type,repo_url,default_branch,base_ref,target_ref,
           language,status,files_count,storage_path,metadata_json,created_at,updated_at)
        SELECT id,user_id,name,description,source_type,repo_url,default_branch,base_ref,target_ref,
               language,status,files_count,storage_path,metadata_json,created_at,updated_at
        FROM projects;
        DROP TABLE projects;
        ALTER TABLE projects_migrated RENAME TO projects;
        CREATE INDEX IF NOT EXISTS projects_user_created ON projects(user_id, created_at DESC);
        """
    )
