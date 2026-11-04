// Roles and who may open what. Safe for the browser (no PIN checking here); the server-side
// check that maps a PIN to a role lives in pins.ts.

export type Role = "staff" | "host" | "owner";

export const ROLE_LABEL: Record<Role, string> = { staff: "Staff", host: "Host", owner: "Owner" };

// Staff → staff screen only; host → host + staff; owner → everything
// (insights, Reset demo, Add sample guests).
export const ACCESS = {
  staff: ["staff", "host", "owner"],
  host: ["host", "owner"],
  owner: ["owner"],
} as const satisfies Record<string, readonly Role[]>;

export type Access = (typeof ACCESS)[keyof typeof ACCESS];

export const WRONG_PIN = "That PIN didn't work. Please try again.";
export const WRONG_ROLE = "This PIN can't open this screen.";
