# Table fill constraints

These rules decide what may be entered in the Raw Litho table and what Upload Data accepts. **This file is the reference.** A change to any rule must update this file in the same change, and new work must follow it.

Each rule lists where it is enforced:
- `validation` means `frontend/src/pages/RawLitho/rawLithoValidation.ts`.
- `upload` means `frontend/src/pages/UploadData/uploadDataValidation.ts`.
- `server` means `backend/BackendApi/Controllers/UploadData/UploadDataValidator.cs` (with `ConditionalRules.cs` and `UploadLookups.cs`).

`upload` and `server` must decide the same errors. Both run the cases in `shared/validation-fixtures/upload-cases.json`; a rule change adds or updates a case there.

## 1. Columns

| Column | Field | Input | Required | Allowed values |
| --- | --- | --- | --- | --- |
| Litho From (m) | `lithoFrom` | depth | yes | number ≥ 0 |
| Litho To (m) | `lithoTo` | depth | yes | number ≥ 0, greater than From |
| Litho Code | `lithoCode` | list | yes | `lithoCode` list |
| Color Code | `colorCode` | list | yes | `colourCode` list |
| CA | `ca` | list | | `caCode` list |
| OM | `om` | list | | `omCode` list |
| OM Facies | `omFacies` | list | | `omFaciesCode` list |
| PY | `py` | list | | `pyCode` list |
| OX | `ox` | list | | `oxCode` list |
| Sedim | `sedim` | list | | `sedimCode` list |
| Redox Code | `redoxCode` | list | yes | `redoxCode` list |
| Lithology Comments | `lithologyComments` | free text | | anything |
| Granulo | `granulo` | list | | digits 0 to 9 |
| Hardness | `hardness` | list | | digits 0 to 9 |

The lists come from `/api/table-constants` and are cached on the PC. Six more fields are stored but hidden:
- `extractionType`
- `corePass`
- `recoveryStart`
- `recoveryEnd`
- `coreEnd`
- `lithologicalDescription`

## 2. Required fields

| Rule | Detail |
| --- | --- |
| Required | Litho From, Litho To, Litho Code, Color Code, Redox Code |
| What counts as empty | blank, or only spaces. `0` is a value. |
| Shown as | pink cell, red `*` in the header |

Where it's enforced: `REQUIRED_COLUMN_KEY_LIST` in `constants.ts`, and `hasValue()` in validation.

## 3. Depths (Litho From, Litho To)

| Rule | Allowed | Not allowed | Shown as |
| --- | --- | --- | --- |
| Format | `12`, `12.5`, `.5`, `12.` | negative, `1e3`, `0x1A`, `+5`, text | refused (input or paste) |
| Decimal comma | `12,5` when pasting (read as `12.5`) | | |
| Order | From **less than** To (`101` to `111`) | From above To (`111` to `101`); same depth twice (`12` to `12`) | **both depth cells red**, tooltip "From must be less than To.", plus a toast (typed or pasted) |
| Overlap | intervals that touch (`0`–`10` and `10`–`20`) | intervals that cross (`0`–`10` and `5`–`12`); the same interval twice | **orange** depth cells, tooltip "This interval overlaps another row" |
| Comparison | by number: `120` equals `120.0` | | |
| Sorting | rows re-sort by From when you leave a depth cell or press Enter | | |

The value you type is **kept**, never put back. A wrong order shows in red until you fix it.

Where it's enforced:
- `isValidDepth`, `hasInvalidDepthRange`, `findOverlappingIntervalRowIds` in validation.
- `commitDepth` in `rawLithoDocumentOperations.ts`.

## 4. List (lookup) cells

| Rule | Detail |
| --- | --- |
| Only list codes | a cell takes a code from its list, or **Empty** (stores `""`) |
| Typed text that matches nothing | flagged "Select a valid value" when you leave the cell; the old value stays |
| Case | typing, pasting and import match without regard to case and store the list's own spelling (`01m` → `01M`) |
| Empty list | the cell shows `No values` and is disabled |

Where it's enforced: `components/dataTable/LookupAutocomplete.tsx`, and `canonicalizeLookupCodes` and `hasInvalidLookupValues` in validation.

## 5. Conditional rules

| Rule | When | Then | Red cell |
| --- | --- | --- | --- |
| 1 | OM has a value, **or** Litho is `01M` `24M` `46M` `0-L` `26L` `L--` | OM Facies is required | OM Facies |
| 1b | OM Facies has a value | OM is required | OM |
| 2 | Litho is `0-C` `26C` `CA-` | CA is required | CA |
| 3 | Redox is `O` `Y` `lY` `lGrB` `GnRd` `BrGn` | OX is required | OX |
| 4 | Redox is `Bl` `dGn` `Gr` `WGr` `GrGn` `GnGr` | OX must be empty | OX |

- Codes match exactly: case matters, and spaces around them are ignored.
- A rule is checked on the row's final values, however they were entered: typing, a list, paste or import.
- Nothing is filled in or cleared for you.
- A broken rule does not stop typing, paste or autosave, but it **blocks Add row** (section 7) and Save JSON (section 9). It is checked once the required cells are filled.

Where it's enforced: `CONDITIONAL_RULE_CODES` and `findConditionalRuleIssues` in validation.

## 6. Spaces in text

| Field | Rule |
| --- | --- |
| Lithology Comments, Lithological Description | spaces kept; Lithology Comments drops leading spaces |
| Every other field | all spaces removed while typing or pasting, including a multi-cell paste (`2 6C` → `26C`) |

Where it's enforced: `COMMENT_FIELD_KEYS` in `constants.ts`, and `normalizeFieldValue` in `rawLithoHelpers.ts`.

## 7. Adding a row (F4, Add row, Tab or ↓ from the last cell)

The last row is checked in this order. The first problem stops the add, shows a toast and puts the caret on the cell to fix. For a conditional rule the toast gives the rule, e.g. "CA is required for this Litho code. Fix it before adding a row."

| Order | Problem | Caret goes to |
| --- | --- | --- |
| 1 | a required cell is empty | the first empty required cell |
| 2 | a depth is not a number, or From is not less than To | Litho To |
| 3 | the interval overlaps another row | Litho To |
| 4 | a conditional rule (section 5) is broken | the red cell (OM Facies, OM, CA or OX) |

The new row gets:
- **Litho From:** the previous row's Litho To.
- **Copied from the previous row:** Litho Code, Color Code, Redox Code and OX.
- **The caret:** it starts in Litho To.

Where it's enforced: `findRowIssue` in validation, and `createRowFromPrevious` in `constants.ts`.

## 8. Paste (Ctrl+V)

A paste is **all or nothing**. Nothing changes if it would:

- run past the last row or last column (a paste never adds rows);
- touch a disabled cell;
- not match the shape of the selected cells;
- put text in a depth, or a code that isn't in its list;
- empty a required cell that has a value;
- make From not less than To, or make intervals overlap.

Where it's enforced: `planPaste` in `rawLithoClipboard.ts`, and `applyCellEdits` in `rawLithoDocumentOperations.ts`.

## 9. Save JSON

Save is refused, with a toast naming the row, while any of these is true. They are checked in this order:

1. A required cell is empty, a depth is not a number, or From is not less than To.
2. A list code isn't in its list.
3. Two intervals overlap.
4. A conditional rule (section 5) is broken.

Where it's enforced: the Save handler in `RawLitho.tsx`.

## 10. Upload Data

| Severity | What | Effect |
| --- | --- | --- |
| Error | a missing project, drillhole or rows; a depth that is missing, empty or not a number (section 3); From not less than To; an interval that overlaps another, or the same interval twice (both rows); an unknown list code (any case, spaces around ignored); a broken conditional rule, with codes read as their list spells them (`01m` is `01M`); a non-text value in a text field | **blocks the upload** |
| Error | a value the database would cut or round: project over 10 characters, drillhole over 20, a code over 20, Lithology Comments over 254, a depth with more than 2 decimals (`12.505`; `12.500` is fine) | **blocks the upload** |
| Warning | an empty required list field; a missing campaign or timestamp, or one that is not valid (neither is stored); lists that could not be checked (lookup data unavailable) | allowed |

Granulo and Hardness are always checked against `0`–`9`, even when the other lists are unavailable. A row's `id` is not checked (it is not stored).

Where it's enforced: `upload` and `server`. The Raw Litho page does not check the database limits; they show on Upload Data.

## 11. Cell colours

From strongest to weakest:

| Colour | Meaning |
| --- | --- |
| blue | selected (Ctrl+click or drag) |
| orange | interval overlaps another row |
| red | From is not less than To, or a broken conditional rule (tooltip gives the reason) |
| pink | required cell is empty |
