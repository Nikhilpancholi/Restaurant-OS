# Isolated MySQL 8.4 regression profile

Run these suites from `backend` on Windows with a previously verified,
disposable MySQL 8.4.13 lab. They write synthetic data. The legacy suites
delete whole tables. Keep the separate MySQL 8.0 profiles unchanged.

The profile expects an owner-controlled `%LOCALAPPDATA%\ros-e1-8413` directory.
Keep the following private inputs outside the repository.

- `Verify-Lab.ps1` must fail with a nonzero exit code on any mismatch in
  executable authenticity, process and listener ownership, defaults file,
  data directory, UUID, TLS, database identity or scoped grants. Review
  the local script before use.
- `ca.pem` must identify the private CA for the server at `127.0.0.1:34851`.
- `lab.json` supplies `uuid`, `host`, numeric `port`, `database` (`rose1test`),
  uppercase SHA-256 `caHash`, and `app` with `user` (`e1app`) and `secret`.
- Legacy tests also require `e33.json` with the same `uuid`, `database`
  (`rose33reset`), `user` (`e33app`) and a separate `secret`. Use random
  64-character lowercase hex secrets. Both app accounts require TLS and
  only SELECT, INSERT, UPDATE and DELETE on their respective schemas.

Both schemas must have the baseline and invoice recovery migrations applied
from the unchanged SQL files. Use a clean shell without inherited database
settings. Obtain the approved UUID independently from the disposable server's
verified identity. Never derive the authorization value from the connection
metadata or use the UUID of another environment.

```powershell
$env:ROS_E2_DISPOSABLE_UUID = '<independently verified UUID>'
$env:ROS_E2_SUITE = 'combined'
.\node_modules\.bin\vitest.cmd run --config tests/mysql84/vitest.config.ts
```

Only when the dedicated reset schema is disposable, run the original suites
with the same UUID pin and the following explicit reset authorization.

```powershell
$env:ROS_E2_SUITE = 'legacy'
$env:ROS_E33_RESET_SCHEMA = 'rose33reset'
.\node_modules\.bin\vitest.cmd run --config tests/mysql84/vitest.config.ts
```

The standalone [invoice recovery probe](../../../docs/testing/INVOICE_RECOVERY_MYSQL84.md)
uses a different lab. Do not point it at either regression schema.
