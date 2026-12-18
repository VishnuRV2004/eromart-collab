# Register settings

Open `/#settings` or choose Settings in the existing sidebar. The workspace follows `Eromart_Settings.html`; the global sidebar and its customization dialog retain their existing implementation.

| Section / control | Register behavior |
| --- | --- |
| General → Save language | Saves one of eight language preferences in register data and the device language preference. Existing translations are used; missing translations fall back to English. |
| GST & tax → Save GST details | Validates the native GSTIN checksum, 14-digit FSSAI number and 0–100% rate with at most two decimal places. Uses the existing tax workflow and preserves completed and payment-locked bills. |
| GST & tax → Apply to category | Updates existing products in the selected category. Blank rate inherits the shop rate; blank HSN clears the product override. Historical receipts retain their snapshots. |
| Receipt printing → Save print settings | Saves business name, multiline address, footer, paper size and HSN preference for real customer receipts. The live sample updates before saving. |
| Receipt printing → Print sample | Sends an escaped sample to the existing print target, using 58 mm, 80 mm or A4 formatting and the browser print dialog. |
| Cashier login | Uses real staff records, hashed PINs, roles, first-manager recovery, last-manager validation and manager approvals. Set up/Edit manager, Edit staff, Add staff member and New recovery code reuse native dialogs. Turning login off requires the existing confirmation. |
| Backup & restore | Downloads a full register backup. Folder selection, resume and turn-off use the existing browser/Android backup provider. Check backup validates data/photos and opens the native counts/confirmation dialog. Restore downloads a safety copy and keeps local PINs and access keys. |
| Owner sync | Authenticates the register key before saving pairing. Sync now uses the existing revision-based sync. Portal buttons open the configured owner, back-office and staff endpoints. HTTPS is required except on loopback development servers. |
| Desktop / Android app | Uses the browser installation prompt when available, otherwise explains the browser install menu. Installed Android version/storage guidance remains available. |
| Kitchen inventory | Saves the expiry-alert window used by Stock management. Open stock module navigates to real inventory; Advanced inventory settings retains the existing mode/posting/language/options workflow. |

New DOM IDs and delegated actions use `ss-` / `data-ss-act` to avoid collisions with other modules. Settings mutations pass through the shared save/approval/persistence/sync adapter. No separate prototype settings store is introduced. Settings assets are served by the app server and precached for offline use.

## Verification

- Automated settings coverage: atomic validation, tax/payment history protection, category overrides, escaped paper-size previews, language/expiry backup round trips, preserved local credentials, reconnect requirements after an unpaired restore, manager approval classification and owner-origin validation.
- Full register regression suite: `npm test`.
- Browser comparison against the supplied HTML: font family/size/weight, line height, letter spacing, text/background colors, borders, radii, padding, margins, display and gaps matched for the shared widgets in all seven sections. Production help text describes the real workflows rather than the prototype stubs.
- Browser layout checks: all seven sections at 320, 390, 768, 1024, 1440 and 1920 pixels; no document or field/button horizontal overflow. Manager and inventory dialogs also checked at 320 × 640.
- Isolated demo browser checks: persistent language preferences, invalid and valid GST, tax switch, category changes/clearing, live receipt edits, saved print preferences, required manager fields, expiry validation/save, advanced inventory dialog, Stock navigation, installation fallback, backup download, invalid backup rejection, full restore with downloaded safety copy, rejected/correct owner key, sync and all three portal destinations.
- Sample printing verified using a preview-only print stub and the real print target. Physical printer output, browser/OS folder permissions and actual app installation require the corresponding device/browser capabilities. Staff PIN hashing/role/recovery behavior is covered by the existing native staff tests; browser testing does not create or rotate credentials.

Preview data, test access keys, uploaded backup fixtures and the local comparison server live outside the repository and are not shipped.
