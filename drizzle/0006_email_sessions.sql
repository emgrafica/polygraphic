CREATE TABLE email_sessions(token_hash TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES email_accounts(account_id), expires INTEGER NOT NULL);
