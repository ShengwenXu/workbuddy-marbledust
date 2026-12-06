# Security Policy

## Scope & Architecture Boundaries

WorkBuddy MarbleDust is intentionally designed as a **non-invasive, local-only** visual skinning tool:

1. **Zero binary tampering**: It never modifies `WorkBuddy.app`, `WorkBuddy.exe`, `app.asar`, or official code signatures.
2. **Loopback-only CDP**: Remote debugging is bound strictly to `127.0.0.1` (default port `9342`), never `0.0.0.0`.
3. **Process & signature checks**:
   - On macOS, the CLI verifies WorkBuddy's strict `codesign` validity and official Tencent Team ID (`FN2V63AD2J`) before launching, and confirms the CDP port listener belongs to WorkBuddy's process tree before injecting.
   - On Windows, the CLI checks Authenticode signature status and confirms the CDP listening PID belongs to `WorkBuddy.exe`.
4. **Offline rendering**: All sculpture images and custom user images are read locally and embedded as Data URLs. Zero telemetry, zero network requests, zero access to chat content or user credentials.

## Important Security Notice

While WorkBuddy runs with `--remote-debugging-port` enabled, any local process running under the same OS user account can connect to `http://127.0.0.1:<port>` without authentication.

- Do not run untrusted local executables while the skin is active.
- Run `node cli.mjs restore` whenever you want to close the loopback CDP port completely and return WorkBuddy to normal launch mode.

## Reporting a Vulnerability

If you discover a path-traversal issue, process verification bypass, or unsafe injection edge case, please open a private security advisory on GitHub (or report cleanly with reproduction steps and OS/WorkBuddy version).
