/** The text link to /pick on the home page, a member's pages and a public city's page (cal-product-pick-door-v1). It names no city and no
 *  result. Inline style: a member's page is sandboxed and has its own style sheet. */
export const PICK_ASK = "Which city took less damage? Pick one.";
export const pickDoor = (ref: "member" | "gh", hub = "", css = "") => `<p class="cal-door" style="margin:14px 0;font:400 15px/1.45 'IBM Plex Sans',system-ui,sans-serif;${css}"><a href="${hub.replace(/\/$/, "")}/pick?ref=${ref}" style="display:inline-flex;align-items:center;min-height:44px;color:inherit;text-decoration:underline;text-underline-offset:4px">${PICK_ASK}</a></p><style>.cal-door a:focus-visible{outline:2px solid #8B6CF6;outline-offset:2px;border-radius:4px}</style>`;
