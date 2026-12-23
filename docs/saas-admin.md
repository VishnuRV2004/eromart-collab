# Quickbill SaaS administration

The SaaS workspace uses the same website login surface at `/saas`, with a separate administrator email/password. A tenant account signs in from `/` and opens that tenant's own register. The server determines the role from its session; changing an ID in the page or URL cannot select another tenant. Existing device-only installs and `/` remain available when SaaS mode is not enabled.

## Local preview and first administrator

Node.js 20 or newer is required. SaaS mode is optional and off by default. Start a new local server with a dedicated data directory and a long random administrator password:

```powershell
$env:QUICKBILL_ADMIN_EMAIL = 'admin@example.test'
$env:QUICKBILL_ADMIN_PASSWORD = 'replace-with-a-long-random-password'
$env:EROMART_DATA_DIR = '.eromart-saas-data'
npm start
```

Open `http://127.0.0.1:4173/saas`. The first start stores a salted password hash, private lease-signing key, plans, tenants, sessions and audit history under `<EROMART_DATA_DIR>/saas/`. Keep that directory on persistent storage and include it in protected backups. The SaaS server uses one Node process and local JSON files; it must be moved to a transactional shared database before running multiple server replicas. Use HTTPS, a server-only administrator secret, a restrictive origin list, persistent encrypted storage and tested restore procedures for a hosted service. Never commit the data directory or credentials.

For a production Android build, set the repository variable `QUICKBILL_ACCOUNT_SERVER` to the public HTTPS origin before running the Android workflow. The build embeds that origin in the app; an empty variable leaves the normal account-server setup screen available. The SaaS host must allow `https://appassets.androidplatform.net` and any hosted web origin in `QUICKBILL_ALLOWED_ORIGINS`, separated by commas. Public signup and app access require a reachable server; this repository does not configure hosting or create production credentials.

## Tenant lifecycle

The admin workspace includes Overview, Tenants, Plans, Renewals and Audit log. An admin can create a tenant and share its one-time activation code privately, assign dates and a plan, inherit or override modules, edit contact details, renew, hold, resume, terminate and explicitly reactivate accounts. Each access change and support data view/export requires a reason and appears in the audit log. Tenant snapshots are read-only in the admin workspace.

Payments are recorded manually after an external payment is received. This code does not collect money, call a payment provider, or automatically renew. Renewal identifiers make retries idempotent, and repeated payment references for a tenant are rejected. Expired, held and terminated accounts keep their data and backups. A known expired subscription becomes read-only immediately; a signed offline check can last up to 24 hours but never beyond the subscription end. A hold or remote module change takes effect when a device reconnects or its existing offline check expires.

Each tenant's cloud register is selected from the authenticated server account, not a caller-supplied tenant ID. Register writes use optimistic versions and operation identifiers; when another device is ahead, the app keeps the local copy and asks the user to back it up and explicitly load the cloud copy. Cashier PINs and recovery keys are not uploaded. Local settings show account status, assigned modules, sync state, backup download and password change.

## Deployment and Play Store

The repository includes account and subscription workflow code, not an operated production SaaS service. Before launch, configure and monitor the HTTPS host, administrator secret, backup retention/restore, incident response, rate limits and an appropriate database and authentication controls for the expected tenant count. The Android client has no embedded production address unless `QUICKBILL_ACCOUNT_SERVER` is configured.

There is no in-app payment flow. Google Play rules depend on the digital service, distribution regions, and current program/enrollment requirements. Review the applicable [Google Play payments policy](https://support.google.com/googleplay/android-developer/answer/10281818?hl=en) and [Play Console payments setup](https://support.google.com/googleplay/android-developer/answer/9858738?hl=en-GB) before offering subscription purchases to Play-distributed users.

The server follows tenant-context isolation by deriving tenant access from the authenticated session and applying module checks server-side. Review the [OWASP multi-tenant security cheat sheet](https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html) when preparing a hosted deployment. The single-process JSON store is a deployment limit, not a multi-replica data layer.

Run `npm test` for the register and SaaS regression suite. Android CI also builds and lints the APK, verifies its bundled web assets and signature, and accepts the optional public account-server build variable.


### Additional tenant users

During tenant creation, select **Create an additional user for this tenant** and enter the person's name and a distinct email address. The result displays separate activation codes for the owner and additional user. Each person activates their account from the shared login and sets their own password; no shared password is required.

Tenant details list the owner and additional users. **Add user** creates another login for an existing tenant (up to 25 additional users). **Reset activation** issues a new code and revokes only that user's online sessions. Codes expire after 48 hours. Emails must be unique across the administrator, owners and additional users.

All these users have the tenant's application access, sharing its register, subscription and module assignment. Tenant holds, expiry and module rules apply to every user. A user changing their password revokes their own sessions. Local cashier PINs remain separate from cloud user accounts. Concurrent register updates retain the existing version conflict checks.

**Fill sample data** in the tenant, new-user, plan and renewal forms supplies editable examples. It does not save anything until the admin submits the form. Sample payment references begin with DEMO and do not represent actual payments.


### Workspace appearance

The SaaS workspace uses the Eromart logo's navy and red accents, a white main canvas, bordered cards with subtle shadows, and a light grey sidebar. The sidebar control collapses to an icon rail on desktop and a compact header on mobile; its preference is saved on the current device. Icon buttons retain accessible names and tooltips. Recent activity sits directly below renewals on wide displays, with a compact platform snapshot alongside.
