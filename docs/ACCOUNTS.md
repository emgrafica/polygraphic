# Accounts, verification and recovery

## Customer flow

1. Open **Sign in**, choose **Create an account**, and enter an email/password.
2. Follow the verification email and choose **Verify email address**. Verification lasts until account state is changed; the individual link expires after 24 hours.
3. Sign in on any browser with the same email account to access saved stories.
4. Use **Forgot your password?** or **Your account → Reset password** to request a reset email.
5. Follow the reset link within 30 minutes, enter a matching new password twice, then sign in again.

Passwords must contain 12–128 characters. Unverified customers can continue editing their private drafts. Verification confirms the email address; it does not merge accounts or automatically sign another browser into an account.

Existing accounts can choose **Send verification email** in account settings. Customers who started with ChatGPT sign-in can use **Add email sign-in** while signed into that existing account. Matching email addresses alone never merge accounts.

## Draft linking

Anonymous drafts belong to the browser workspace identified by an HttpOnly cookie. On sign-in, eligible unclaimed workspaces are assigned to the authenticated account. Story IDs and content remain unchanged. Other browsers can contribute their own unclaimed drafts to the same account.

A workspace already claimed by one account cannot be claimed by another. Sign-out removes the email session; the previous guest key cannot access drafts claimed by that account. Customers should sign in from the browser holding anonymous drafts before clearing site cookies or changing devices.

## Security implementation

- Passwords: unique salts and scrypt with N=16384, r=8, p=5 and a 32-byte derived key.
- Sessions: random 256-bit bearer values, hashes stored in D1, seven-day lifetime, HttpOnly and SameSite=Lax cookies, Secure on HTTPS.
- Account links: random 256-bit tokens, only SHA-256 hashes persisted, purpose-bound verification/reset records and expiry checks.
- Single use: atomic credential/verification versions prevent replay; reset invalidates all prior email sessions and outstanding account links.
- Requests: same-origin checks, bounded JSON input and persistent throttles by email/IP.
- Privacy: password-recovery requests return the same response for known and unknown addresses. Background email delivery avoids exposing provider latency through the Worker response.
- Links: canonical `https://polygraphic.app/` URLs carry tokens in fragments, cleared before forms appear. Initial navigation does not consume links, protecting against email scanners. Existing-tab fragment navigation is supported.
- Presentation text: validated and escaped plain text; no arbitrary user scripts or HTML.

Current request limits include 15 sign-in attempts per email/hour, five recovery or verification requests per email/hour and IP-based limits. The limits are implementation safeguards, not a substitute for monitoring abuse and provider quotas.

## Recovery outcomes

A successful reset proves access to the target mailbox, marks that email verified, changes the credential version and signs out old email sessions. It does not delete stories or publish drafts. The user must sign in with the new password; the old password is rejected.

If a link is expired or already used, request another. If delivery is unavailable, resend/recovery requests return an explicit temporary-unavailable message. A failed signup email leaves the account usable with a resend option.

## Access boundaries and remaining scope

Public library/demo access is independent of customer authentication. Shared presentations are public only after the owner chooses to publish. Draft APIs authorize ownership on the server. Stripe remains disabled during testing.

The product does not currently provide MFA, team roles, an account deletion UI, an email-change UI or an administrative recovery console. Support is `studio@emgrafica.com`; do not ask customers to disclose passwords or reset tokens in public reports. Legacy platform authentication sessions are managed by Sites, independently of email-session versioning.
