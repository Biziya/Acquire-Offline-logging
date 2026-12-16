# Master prompt: Windows + AD-group access

Give this file to an AI coding agent (Claude Code or Codex) working in another
app's repository. It ports Acquire's website access model to that app: Windows
proves who the user is, Active Directory groups decide who may use the website,
the backend enforces it, and the frontend only chooses what to show.

The sections follow the order of Acquire's
[`backend/BackendApi/Auth/README.md`](../../backend/BackendApi/Auth/README.md), so this prompt,
the source README and the target app's new README read the same way.

Fill in **Target app** and the **target** column of the file mapping, then
hand the whole file to the agent. The Drilling Map values are filled in as a
worked example: it was ported this way in
[Biziya/Drilling_map PR #29](https://github.com/Biziya/Drilling_map/pull/29).

---

## Role and rules

You are porting an existing, tested access model from Acquire Offline Logging
(`C:\Users\Bek\Documents\Projects\Acquire-Offline-logging`) into the target
app. Read the Acquire files named below before writing anything; copy their
logic and names, and change only what the target app needs.

- Run the gstack check from the target repo's `AGENTS.md` first. Stop if it reports `GSTACK_MISSING`.
- Start a new branch from the target's base branch. Deliver one PR. The owner merges.
- Write the tests first and watch them fail, then write the code.
- Commit after each completed step with a clear message. Keep the repo's
  `HANDOFF.md` (or equivalent) up to date as you finish tasks.
- Follow the target's versioning rules. A new feature is usually a MINOR bump with a CHANGELOG entry.
- Don't change anything on the target's **Do not change** list. Routes and
  response shapes stay as they are; adding a field is allowed.
- Never print secrets from settings files. Never send the user's name or email to an outside service.
- Don't invent group names or server origins. Use a clearly marked placeholder and list it as an open item.

## Target app

| Item | Value (Drilling Map example) |
| --- | --- |
| Name | Drilling Map (`APP_CONFIG.title`) |
| Repo path | `C:\Users\Bek\Documents\Projects\Drilling_map` |
| Base branch / new branch | `main` / `feat/ad-group-access` |
| Backend | ASP.NET Core .NET 10, `backend/` (namespace `Backend`), tests in `tests/backend.Tests` |
| Frontend | React 19 + Vite, `frontend/`, Vitest tests in `frontend/tests` |
| API origin | dev `http://localhost:5236`, prod `http://10.27.27.140:5236` |
| Frontend origin | dev `http://localhost:5173`, prod: **ask the owner** |
| Allowed groups | **ask the owner**; placeholder `BDOM\DrillingMap_Users` |
| Anonymous routes | `/api/health` (online check), `/api/me` (who am I; challenges by itself) |
| Protected routes | everything else: `/api/exploration-map`, `/api/techno-map`, `/api/Dashboard/*` |
| Offline behaviour | the last backend answer is saved and used while the API can't be reached |

## In short

- **Who you are** comes from Windows. The API uses Windows Integrated Authentication (Negotiate: Kerberos, or NTLM as a fallback). No passwords, tokens or cookies of the app's own.
- **Whether you may use the website** comes from AD groups in `Auth:AllowedGroups`. Membership of **any one** group is enough. An empty list turns the check off.
- **The backend enforces it** with a fallback authorization policy: `401` with a Negotiate challenge for anonymous calls, `403` for signed-in users outside the groups.
- **The frontend only chooses what to show:** the app, or an Access denied page that names the account. The who-am-I call answers `200` with `isAuthorized` even for refused users, so the page can say who was refused.

## Structure (file mapping)

| Piece | Acquire (source) | Target (Drilling Map) |
| --- | --- | --- |
| Group check | `backend/BackendApi/Auth/AllowedGroupAccess.cs` | `backend/Auth/AllowedGroupAccess.cs`, copied, namespace `Backend.Auth` |
| Settings reader | `Data/ConfigurationExtensions.cs`: `GetAllowedGroups()`, `AllowedGroupsKey` | `backend/Auth/AuthConfiguration.cs`: only `GetAllowedGroups` and the `.\Group` rule. Drop impersonation and the old single-group key |
| Negotiate, fallback policy, startup log | `Program.cs` | `backend/Program.cs`, same blocks. No impersonation condition: the policy is on whenever groups are configured |
| Who am I | `StatusController` `?includeUser=true` → `isAuthorized` | Keep `GET /api/me` (`AccountController`): `[AllowAnonymous]`, challenge when anonymous, add `IsAuthorized` to `AccountInfo` |
| Anonymous health | `[AllowAnonymous]` on `StatusController` | `app.MapGet("/api/health", …).AllowAnonymous()` |
| Frontend identity | `services/currentUser.ts` | Reuse `components/UserAccount/account.ts` `loadAccount()`. Share one in-flight request with the account card. A missing `isAuthorized` means true |
| Frontend gate | `services/websiteAccess.ts` | `frontend/src/services/websiteAccess.ts`: same `allowed / denied / unverified` and `backend / cache / none`. Cache via `utils/storage.ts` (`readStored`, `writeStored`), key `website-access` |
| Polling hook | `hooks/useAccessCheck.ts` | `frontend/src/hooks/useAccessCheck.ts`: retry every 10 s, refresh every 60 s |
| Denied page | `pages/AccessDenied/AccessDenied.tsx` | Same path, restyled with the target's theme classes. App name from `APP_CONFIG.title` |
| App wiring | `App.tsx`: anything but `allowed` shows `AccessDenied` | `frontend/src/App.tsx`: the same, after all hooks and before the sidebar and pages mount |
| Credentials on data calls | `credentials: "include"` | `services/api/http.ts` `requestJson`. The anonymous health poll doesn't need it |
| CORS | explicit origin + `AllowCredentials()` | Replace `AllowAnyOrigin`, which can't carry credentials, with one default policy for `AccountFrontendOrigin` (Development default `http://localhost:5173`) |
| Test auth | `BackendApi.Tests/ApiFactory.cs` `TestAuthHandler` (`X-Test-User`, `X-Test-Groups`) | `tests/backend.Tests/ApiFactory.cs`; add the `Microsoft.AspNetCore.Mvc.Testing` package |
| Backend tests | `Auth/AllowedGroupAccessTests.cs` | `tests/backend.Tests/Auth/AllowedGroupAccessTests.cs`; update `AccountTests.cs` |
| Frontend tests | `tests/accessCheck.test.tsx` | `frontend/tests/accessCheck.test.jsx`. Mock `useAccessCheck` as allowed in the existing tests that render `App` |
| Settings | `appsettings.json` groups, `appsettings.Development.json` `[ "" ]` | Same keys; create `backend/appsettings.Development.json` |
| Launch profiles | `.claude/launch.json` `backend-group-member` / `backend-not-member` | The same two (`BUILTIN\Users` / `BUILTIN\Backup Operators`) |
| Docs | `backend/BackendApi/Auth/README.md` | `backend/Auth/README.md` with the same headings, linked from the README, backend README and HANDOFF |

## Settings

- `Auth:AllowedGroups`: an array. Domain groups are written `BDOM\\Group`, and local groups on the API server `.\\Group`. In JSON the backslash is doubled.
- `appsettings.Development.json`: `"Auth": { "AllowedGroups": [ "" ] }`. A blank entry, not `[]`: .NET merges arrays by position, so `[]` would keep the base file's groups. Add one `""` per group listed in the base file.
- The frontend origin (`AccountFrontendOrigin` in Drilling Map): the exact site origin, without a path. It is required whenever the site and the API are on different origins.
- On IIS, use environment variables: `Auth__AllowedGroups__0`, `Auth__AllowedGroups__1`, … and the origin key. Keep both **Windows** and **Anonymous** Authentication on.
- Startup log:
  - when groups are configured, an information line lists them;
  - with no groups, a warning in Development and an error elsewhere;
  - with no origin outside Development, an error.

## Decision rules

| Request | No groups | Groups set |
| --- | --- | --- |
| Health, anonymous | `200` | `200` |
| Who am I, anonymous | `401` challenge | `401` challenge |
| Who am I, signed in | `200`, `isAuthorized: true` | `200`, `isAuthorized` = in any group |
| Any other route, anonymous | `200` | `401` challenge |
| Any other route, signed in, in a group | `200` | `200` |
| Any other route, signed in, in no group | `200` | `403` |

## Flow charts

Copy the charts from Acquire's Auth README, renaming the routes:

1. **Windows sign-in handshake:** who-am-I → `401 Negotiate` → Kerberos/NTLM → retry → `200` with `isAuthorized`.
2. **One API request:** CORS → authentication → anonymous endpoint? → groups configured? → authenticated? → `IsInRole` for any group? → `200`, `401` or `403`.
3. **`AllowedGroupAccess.IsAllowed`:** blank groups mean allowed; anonymous means refused; otherwise any `IsInRole` (a `SystemException` counts as "not a member").
4. **Frontend gate:** who-am-I answered → save → `allowed` or `denied`; failed → saved answer, or `unverified` with Check again; refresh every 60 s, retry every 10 s.

Drop Acquire's upload and SQL impersonation chart unless the target has those features.

## Steps

1. Run the gstack check. Then `git switch main && git pull && git switch -c feat/ad-group-access`.
2. **Tests first:**
   - add `ApiFactory`, `AllowedGroupAccessTests` and a route table:
     - health is `200` anonymously;
     - who-am-I is `401` anonymous, and `200` with `isAuthorized` when signed in;
     - each data route returns `401`, `403` or `200`;
   - add a CORS preflight test for the configured origin and for another origin;
   - for the `200` cases, seed whatever cache the controller reads (Drilling Map: `IMemoryCache` key `map:exploration`), so no database is needed.
3. **Backend:**
   - add `AllowedGroupAccess.cs` and `AuthConfiguration.cs`;
   - change `Program.cs`: Negotiate, the fallback policy, CORS, the startup log, anonymous health and `UseAuthorization()`;
   - update the who-am-I controller and the appsettings files;
   - remove settings the new model replaces (Drilling Map: `AccountNegotiate` and the `AccountAuthentication` record).
4. **Frontend:**
   - add `websiteAccess.ts`, `useAccessCheck.ts` and `AccessDenied.tsx`;
   - wire them into `App.tsx`;
   - add `credentials` to data requests and `isAuthorized` to the account type;
   - write the access-check tests;
   - mock the gate in the other tests that render the app.
5. **Docs:**
   - write `backend/Auth/README.md` with the headings listed under Documentation;
   - update the root README, backend README, HANDOFF and CHANGELOG.
6. **Version:** bump per the target's rules (Drilling Map: `npm run version:bump -- minor` from `frontend/`, giving 1.3.0.0).
7. **Push and open one PR.** List the open items, such as the group names and the production origin, as a checklist in the PR.

## Tests

**Backend:**
- `IsAllowed`:
  - no groups means allowed;
  - any one group is enough;
  - anonymous is refused.
- `GetAllowedGroups`:
  - trims entries and drops blanks and duplicates;
  - turns `.\` into the machine name;
  - no keys means an empty list.
- The route table under Decision rules.
- Who-am-I returns `isAuthorized` true and false.
- CORS headers are sent only for the configured origin.

**Frontend:**
- A member sees the app.
- A non-member sees Access denied with the account name, and no navigation.
- A missing `isAuthorized` means allowed.
- Who-am-I is called with credentials.
- When offline, the saved answer is used; an allowed user still opens the app.
- A never-verified user sees "Can't verify", and Check again recovers.
- A `401` is treated like unreachable.

TestServer can't run Negotiate, so `TestAuthHandler`'s challenge is a plain `401` without `WWW-Authenticate`. Check that header live with `curl -i` instead.

## Documentation

Write `backend/Auth/README.md` with these headings, in this order:

1. In short
2. Structure
3. Settings
4. Decision rules
5. Flow charts
6. Operations: groups, sign out and back in, IIS, troubleshooting
7. Testing

Include the troubleshooting table, plus the target-specific rows (Drilling Map: a CORS error means the origin setting is wrong; the placeholder group matches nobody).

## Verification

1. Run the repo's full checks (Drilling Map: `.\check.ps1`, or `npm run lint`, `typecheck`, `test` and `build` in `frontend/`, plus `dotnet test tests/backend.Tests`).
2. Run curl checks:
   - health returns `200` without credentials;
   - a data route returns `401` with `WWW-Authenticate: Negotiate`.
3. Call who-am-I as yourself: `Invoke-WebRequest <api>/api/me -UseDefaultCredentials` (Git Bash curl can't do Windows sign-in).
4. Check in the browser:
   - with `backend-group-member`, the app opens and makes one who-am-I call;
   - with `backend-not-member`, Access denied names you and data routes return `403`;
   - stop the API after an allowed visit and reload: the app opens from the saved answer;
   - clear the saved answer: "Can't verify" with Check again.
5. If the owner's own backend holds the dev ports, run the built DLL on spare ports with `--urls`, `--contentRoot` and the origin setting. Don't stop processes you didn't start.

## Do not change

Drilling Map's list, from its `HANDOFF.md`:

- The API routes `/api/exploration-map`, `/api/techno-map`, `/api/Dashboard/*` and `/api/health`, and their response shapes. Only the access rules change.
- The SQL schema; `dbo.DRILLING_PROGRESS`; the campaign rules and targets in `appsettings.json`; coordinate/UTM conversion and base-map bounds; `frontend/public/web.config`; `backend/Sql/Reconcile.sql`.
- No CI/CD. No dashboard logic changes. Pages don't import other pages.

For another app, replace this list with that app's own.
