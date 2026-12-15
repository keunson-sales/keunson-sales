# Baemin bid preview candidate (not an installable update)
This isolated read-only candidate does not modify any portal input, submit a form, open a new tab, automate login, or retry restricted access. It is not loaded by the current service worker. The current office and store update manifests remain unchanged.

Run `node baemin-bid-preview.test.js` for pure schedule tests. These tests do not prove the live DOM, form ownership, radio labels, placeholder text, actual allowed price increment, or saving behavior. The portal validator deliberately fails closed if those elements cannot be uniquely verified.

Before an actual release: confirm the ordinary authorized platform workflow and allowed automation; test on Windows using the actual extension and authorized store session; verify form structure, price increment, post-save confirmation and actual observed price; implement explicit scheduler opt-in, one executing device, job deduplication, state/expiry checks, and change history; test no changes to budget/mode and no retries on access restrictions. Only after full cumulative package testing should the update manifest be advanced. See the update-channel README.
