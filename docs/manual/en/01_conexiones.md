# 01 Connections

This is the screen every window opens with. Each window works with a single connection.

## Start screen

- **Saved connections**, grouped by folder, with a search box for name, host, and database.
- **Recent**: cards to connect again.
- **New connection**: a searchable gallery of engines in three groups (servers, cloud and analytics, local files). The ones
  without a driver yet show as “Coming soon” and can’t be chosen.
- One click selects a connection; a double click connects.

**A connection’s menu:** Connect or Disconnect · Open in new window · Edit · Duplicate · Copy host · Move to folder… · Delete.

- *Duplicate* doesn’t copy the saved passwords.
- *Delete* also removes its passwords from the keychain and its saved tabs. If it’s open in another window, you’re told first,
  because it closes there. History is kept.
- **Folders** you create are remembered even when empty and show in every window. Remove an empty one with its “×”.

## Form

| Section | What it contains |
|---|---|
| General | Name (required), folder, color (7), and environment: Development, Testing, Staging, or Production |
| Server or File | Host, port, and database, or the file path with “Browse” |
| Authentication | That engine’s methods and “Remember passwords in the system keychain” |
| SSL/TLS encryption | Mode, certificate authority (CA) certificate, reject invalid certificates and, for PostgreSQL and CockroachDB, client certificate and key |
| SSH tunnel | Server, port (22), user, and private key, password, or SSH agent |
| Advanced | Read-only, connection timeout (15 s), query timeout (empty: the one in Settings), and the engine’s own options |

Leaving a form with unsaved changes asks first. “Change engine” keeps what you typed that also applies to the new one.
If the connection changes elsewhere while its form is open (it’s moved to a folder…), the form catches up without losing what you typed.

- **Pasting a connection URL** fills in server, port, database, user, password, and SSL.
- **Test connection** shows the server version and latency, without saving.
- A new connection starts in **Development** with **Read-only** on.
- If it’s Production without “Read-only”, the form recommends turning it on.
- Timeouts accept 1 to 3600 s.
- **Query timeout:** if the connection has its own, it overrides the one in Settings. If left empty, the editor uses the one in
  Settings; the table viewer, editing, and AI agents use 60 s.

## What the environment changes

| Environment | Effect |
|---|---|
| Development and Testing | No extra warnings, except for bulk deletes or changes |
| Staging | Also warns before running heavy queries |
| Production | Also confirms every write and paints the connection red in the status bar |

The color is up to each person and decides nothing. Exception: in old connections with no saved environment, the color red or a
folder named “Producción” count as production.

## When connecting

- If a password is missing, you’re asked for it then, with the option to remember it.
- A connection opens in one window only: if it’s already open in another, that one comes to the front.
- When you switch connections, the previous one’s tabs are saved and closed, and come back when you reconnect.
- Reloading the window resumes the open session without asking for the password again.
- **SSH tunnel:** the server’s fingerprint is checked against `~/.ssh/known_hosts` and NodiDB’s own list. If it’s new, it’s
  recorded; if it changed, it’s rejected.
- **If the network drops** (the computer sleeps, Wi-Fi or VPN changes, the server restarts), the next query reconnects on its own,
  SSH tunnel included. A connection idle for more than 2 seconds is checked before being reused, waiting 4 seconds at most.
  Whatever was running at that moment fails, and can be canceled.
- **SQL Server with a named instance:** the SQL Server Browser service (UDP 1434) provides the port; the one in the form isn’t used.

## Frequently asked questions

### How do I connect with a URL?

Under “New connection”, choose the engine and paste the URL, for example `postgresql://user:password@server:5432/database`. It
fills in the server, port, database, user, password, and SSL.

### How do I use an SSH tunnel?

In the form’s SSH tunnel section, turn it on and enter the server, the user, and a private key, password, or SSH agent. The
database host and port are written as the SSH server sees them: often `localhost`.

### Where are passwords stored?

In the system keychain: Keychain on macOS, Credential Manager on Windows, and the secret service on Linux. Never in a file. If you
don’t check “Remember passwords”, NodiDB asks every time.

### How do I turn off “Read-only”?

Click the permission in the status bar, or edit the connection and turn it off under Advanced. It applies right away.

### Can I have two databases open at once?

Yes, each in its own window: “Open in new window” in the connection’s menu.
