import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import UserAvatar from "../src/components/UserAvatar";
import { userInitials } from "../src/utils/format";
import { cacheVerifiedWindowsIdentity } from "../src/services/IndexDB/windowsIdentityDb";
import { deleteValue, SESSION_STORE } from "../src/services/IndexDB/rawLithoDatabase";

vi.mock("../src/services/currentUser", () => ({
  getCurrentWindowsUser: vi.fn(async () => null),
}));

describe("userInitials", () => {
  it.each([
    ["jdoe", "JD"],
    ["olivier.vansteenlandt", "OV"],
    ["Bek", "BE"],
    ["a_b", "AB"],
    ["x", "X"],
  ])("%s → %s", (username, initials) => {
    expect(userInitials(username)).toBe(initials);
  });
});

describe("user avatar", () => {
  beforeEach(async () => {
    await deleteValue(SESSION_STORE, "windows-identity");
  });

  it("shows initials and the full domain account in its card", async () => {
    await cacheVerifiedWindowsIdentity("CORP\\jdoe", null);
    render(<UserAvatar />);
    const button = await screen.findByRole("button", { name: "Signed in as CORP\\jdoe" });
    expect(button).toHaveTextContent("JD");
    const card = screen.getByRole("tooltip", { hidden: true });
    expect(button).toHaveAttribute("aria-describedby", card.id);
    expect(card).toHaveTextContent("jdoe");
    expect(card).toHaveTextContent("AccountCORP\\jdoe");
    expect(card).toHaveTextContent("DomainCORP");
    expect(card).toHaveTextContent("Last verified");
  });

  it("labels a local account without a domain", async () => {
    await cacheVerifiedWindowsIdentity("Bek", null);
    render(<UserAvatar />);
    const button = await screen.findByRole("button", { name: "Signed in as Bek" });
    expect(button).toHaveTextContent("BE");
    expect(screen.getByRole("tooltip", { hidden: true })).toHaveTextContent("Local account");
  });

  it("shows a neutral label, never a guessed name, without an identity", () => {
    render(<UserAvatar />);
    expect(screen.getByRole("button", { name: "User not identified" })).toBeInTheDocument();
    expect(screen.getByRole("tooltip", { hidden: true })).toHaveTextContent("User not identified");
  });

  it("can be reached with the keyboard", async () => {
    await cacheVerifiedWindowsIdentity("CORP\\jdoe", null);
    render(<UserAvatar />);
    const button = await screen.findByRole("button", { name: "Signed in as CORP\\jdoe" });
    await userEvent.tab();
    expect(button).toHaveFocus();
  });
});
