import { useId } from "react";
import { useCachedWindowsIdentity } from "../hooks/useCachedWindowsIdentity";
import { userInitials } from "../utils/format";

// Neutral text until a previously persisted identity is available.
const NO_USER_LABEL = "User not identified";

function formatVerified(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function PersonIcon({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
    </svg>
  );
}

function Circle({ initials, large = false }: { initials: string | null; large?: boolean }) {
  const size = large ? "size-11 text-base" : "size-8 text-xs";
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${size} ${
        initials ? "bg-rl-side-online" : "bg-rl-disabled"
      }`}
      aria-hidden="true"
    >
      {initials ?? <PersonIcon className={large ? "size-6" : "size-[18px]"} />}
    </span>
  );
}

/*
 * The signed-in Windows user as a round icon at the top right of the page.
 * Hover or keyboard focus shows the full account details. Display only: the
 * cached identity is never used to authorize anything.
 */
function UserAvatar() {
  const identity = useCachedWindowsIdentity();
  const cardId = useId();
  const initials = identity ? userInitials(identity.username) : null;
  const label = identity ? `Signed in as ${identity.fullUsername}` : NO_USER_LABEL;

  return (
    <div className="group/avatar absolute top-3 right-4 z-10">
      <button
        type="button"
        className="flex cursor-default rounded-full border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rl-cell-ring"
        aria-label={label}
        aria-describedby={cardId}
      >
        <Circle initials={initials} />
      </button>

      <div
        id={cardId}
        role="tooltip"
        className="invisible absolute top-full right-0 z-[1200] mt-2 w-max max-w-[min(22rem,calc(100vw-2rem))] rounded-ui border border-rl-border bg-white p-3 text-rl-text opacity-0 shadow-popup transition-opacity duration-150 group-focus-within/avatar:visible group-focus-within/avatar:opacity-100 group-hover/avatar:visible group-hover/avatar:opacity-100"
      >
        <div className="flex items-center gap-3">
          <Circle initials={initials} large />
          <p className={`m-0 font-semibold break-all ${identity ? "" : "text-rl-text-muted italic"}`}>
            {identity ? identity.username : NO_USER_LABEL}
          </p>
        </div>
        {identity && (
          <dl className="m-0 mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-t border-rl-border pt-2 text-xs">
            <dt className="text-rl-text-muted">Account</dt>
            <dd className="m-0 break-all">{identity.fullUsername}</dd>
            <dt className="text-rl-text-muted">Domain</dt>
            <dd className="m-0">{identity.domain || "Local account"}</dd>
            <dt className="text-rl-text-muted">Last verified</dt>
            <dd className="m-0">{formatVerified(identity.lastUpdated)}</dd>
          </dl>
        )}
      </div>
    </div>
  );
}

export default UserAvatar;
