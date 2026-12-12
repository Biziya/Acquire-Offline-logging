import type { LookupRecord, RowField } from "../../types/domain";
import { isLookupRecords } from "../../types/validation";
import { useEffect, useState } from "react";
import { getRawLithoLookup } from "../../services/Api/rawLithoApi";
import {
  readLookupCache,
  saveLookupCache,
} from "../../services/IndexDB/rawLithoLookupCacheDb";
import { RAW_LITHO_LOOKUPS } from "../../services/rawLithoLookupConfig";
import type { UploadLookups } from "./uploadDataValidation";

function createInitialLookups(): UploadLookups {
  return {
    records: {},
    state: Object.fromEntries(
      RAW_LITHO_LOOKUPS.map((lookup) => [lookup.fieldKey, "loading"]),
    ),
  };
}

export function useUploadLookups() {
  const [lookups, setLookups] = useState(createInitialLookups);

  /*
   * Lookup codes for validation and the cell suggestion lists. The server's
   * list comes first and is kept on this PC (the same cache Raw Litho uses).
   * When the server is unreachable, the copy on this PC is used. With neither,
   * the lookup stays "unavailable": its cells take typed codes, and the codes
   * are reported as not checked — never guessed.
   */
  useEffect(() => {
    let isActive = true;

    function setLookup(fieldKey: RowField, records: LookupRecord[] | null) {
      setLookups((current) => ({
        records: records ? { ...current.records, [fieldKey]: records } : current.records,
        state: { ...current.state, [fieldKey]: records ? "ready" : "unavailable" },
      }));
    }

    RAW_LITHO_LOOKUPS.forEach((lookup) => {
      getRawLithoLookup(lookup.fieldKey).then(
        (records) => {
          if (!isActive) return;
          setLookup(lookup.fieldKey, records);
          saveLookupCache(lookup.cacheKey, records).catch((error) =>
            console.error(`Unable to update the ${lookup.label} cache.`, error),
          );
        },
        async () => {
          let cached: LookupRecord[] | null = null;
          try {
            const value = await readLookupCache(lookup.cacheKey);
            if (value?.records?.length && isLookupRecords(value.records, lookup.codeProperty)) {
              cached = value.records;
            }
          } catch (error) {
            console.error(`Unable to read the ${lookup.label} lookup cache.`, error);
          }
          if (isActive) setLookup(lookup.fieldKey, cached);
        },
      );
    });

    return () => {
      isActive = false;
    };
  }, []);

  return lookups;
}
