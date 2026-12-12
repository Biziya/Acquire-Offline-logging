# One-off SQL scripts

Scripts a DBA ran once to diagnose or fix a past problem. The application
does not use them, and they are not part of setting up a new database. Kept
for reference and history; do not delete them.

| Script | What it was for |
| --- | --- |
| `UploadDataUsrDiagnose.sql` | Checks why `usr` held the SQL login (`userAcquire`) instead of the uploader's Windows account. Reads only, except one test call of the procedure that is rolled back |
| `UploadDataUsrFix.sql` | The fix: keep the `@usr` the API passes instead of overwriting it with `SUSER_NAME()` |
| `UploadDataUsrFix.Apply.sql` | Applies that fix, with a preview mode (`@Apply = 0`) |

All three were written for `dbo.InsertUpdateCoreDescr_WellCAD`, the procedure
used before `dbo.insertAcQuireOfflineBek`.

The scripts the application needs (the upload procedure, permissions,
impersonation) stay in `backend/BackendApi/Sql/`.
