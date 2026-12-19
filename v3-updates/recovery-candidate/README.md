# V3 recovery candidate (2026-12-20 KST)
Status: STAGED / NOT INTEGRATED / NOT ACTIVATED. Gen57 remains the operating collector. Do not change the active manifest or restart a healthy store PC on the strength of these component tests.

## Evidence and recurring failures
- Gen51 startup previously misidentified the launcher as an already-running collector. The fix was verified, but reboot coverage was still pending in prior records.
- Gen56 (2026-12-20): last good ad observation 00:21:41; ad layout/loading failure 00:32:33; review dialog detected 00:41:38, dialog inspection required 00:42:09. The detected controls were 닫기 and 오늘 하루 보지 않기. A screenshot afterward showed a normal-looking review screen, but cannot prove the popup's original DOM.
- Gen57 installation preflight passed at 01:22, but the first live startup ended LOGIN_REQUIRED. Manual inspect with one review tab passed; scheduled task then resumed. Live DB verified reviews 01:35 and 01:45; ads 01:37 and 01:45; review sync 01:37 and bid waiting 01:47. At 01:45 cumulative ad spend 972490 (source's VAT basis).
- No proof that all prior failures shared one root cause, or that auth expiry and popup were the same incident. Existing core guard checks auth route or visible password input immediately. Genuine auth expiry must not be bypassed.

## Tested components
- popup_recovery.py: 16/16 browser fixture tests in actual Chromium on Linux. Detects HTML/ARIA dialog, conventional/custom fixed overlay, nested and sibling notices, icon close controls and iframe; rechecks before clicking and after. No force click, arbitrary confirmation, DOM removal, password, payment, consent or edit actions. Not a universal recognizer.
- recovery_policy.py: 19/19 unit tests. Pure decision layer for bounded recovery and two successful current-version DB cycles before promotion. It does not run processes or perform rollback.
- SHA verified exact tested bytes for all four staged Python files. Tests on the merchant's real Windows/browser/profile remain outstanding.

## Required integration before production rollout
1. Integrate popup_recovery only at verified read phases, prior to parsing and after loading problems, using existing origin/shop/auth/access guard. Separate read-only popup handling from review registration and bid changes. Do not dismiss actual security restrictions. For unknown content with no identifiable dismissal, collect minimal local evidence, isolate the module, and safely classify rather than repeatedly retry. Never click generic 확인, 동의, 적용, 저장 or force-click.
2. Keep current 10-minute normal collection, existing portal request limits, independent tab/module errors, and one V3 browser profile. Use passive readiness checks, bounded reload/reopen for verified ordinary read failures. Do not force-close other Chrome, V1, V2 or POS. Unknown popup diagnostics: reason, phase, origin/route matches, visible control count, safe button roles, action result, module, version, timestamps; raw screenshots/DOM local only with limited retention; no cookies, credentials, customer data or authentication tokens in remote DB.
3. Independent watchdog: durable phase and heartbeat, graceful stop lock, process ownership, verified absence of outstanding writes, explicit error taxonomy, 30/120/300-second backoff, maximum 3 attempts per hour. Actual login/security/unknown or uncertain write requires a different state, not infinite restart. Reconcile replies/ads/settlement after uncertain writes; never duplicate submissions. Keep heartbeat and other safe collection paths separate from failures.
4. Update coordinator: validate hashes, regression tests and preflight first. Backup active release and launcher, preserve exact dedicated profile without exporting credentials. Wait for actual healthy verified session before activation; passive wait for transient auth redirects. Stop only owned V3 gracefully, activate candidate, require two distinct post-start durable DB successes for both ads and reviews, no stale reports. Verified candidate software regression triggers rollback to previous healthy release and verify live DB again. Real session expiration is operator action, not rollback/retry loop. Keep deployment status (staged, starting, verification pending, promoted, rolled back, auth required) separate.
5. Durable validation needs historical observations (not only latest status row), and session/read/write checkpoints; integrate with existing Supabase low-load architecture. Existing latest-row status is insufficient for health gate without history or local durable events. No schema or prod change performed.
6. Run synthetic regression: midnight rollover, new popup text, repeated popup, nonstandard icon/overlay, animation/disappearance race, browser restart, no/expired login, transient auth redirect, network timeout, browser crash, access restriction, failed installation, unknown write, duplicate process, current-boot stale lock, rollback, Windows reboot. Run Windows test with existing dedicated profile under controlled conditions, then read-only live checks, then enable writes after verification. Confirm two live collection cycles and at least one midnight transition. Do not call it complete until these checks are evidenced.

References:
- https://playwright.dev/python/docs/api/class-page
- https://playwright.dev/python/docs/dialogs
- https://playwright.dev/python/docs/auth
- https://playwright.dev/python/docs/api/class-browsertype
- https://docs.uipath.com/activities/other/latest/ui-automation/n-close-popup
- https://learn.microsoft.com/en-us/power-automate/desktop-flows/self-healing
- https://learn.microsoft.com/en-us/power-automate/desktop-flows/errors
