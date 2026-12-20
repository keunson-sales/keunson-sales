"""Bounded read-side recovery. No auth bypass or unverified review writes."""
import asyncio
import re
from urllib.parse import urlsplit


async def auth_screen_state(page, expected, origin, auth_pattern, *, pauses=12, sleep=asyncio.sleep):
    """Wait only for the existing page to finish initializing. No login or reload."""
    for i in range(pauses + 1):
        if origin(page.url) != expected:
            return 'ORIGIN_CHANGED'
        if not auth_pattern.search(urlsplit(page.url).path) and not await page.locator('input[type=password]:visible').count():
            if origin(page.url) != expected:
                return 'ORIGIN_CHANGED'
            return 'READY'
        if i < pauses:
            await sleep(1)
    return 'LOGIN_REQUIRED'


def photo_evidence_only_failure(error, rows):
    d = getattr(error, 'details', {})
    return (str(error) == 'REVIEW_DB_MAPPING_UNVERIFIED'
            and d.get('known_verified', 0) > 0
            and d.get('structured_matches', 0) > 0
            and d.get('structured_mismatches') == 0
            and d.get('photo_count_matches') == 0
            and d.get('photo_count_mismatches') == 0
            and d.get('missing', 0) > 0
            and (d.get('nonempty_matches', 0) > 0 or not any((r.get('structured') or {}).get('contents') for r in rows))
            and any((r.get('structured') or {}).get('image_urls') for r in rows))


async def collect_known_photo_anchors(page, read_cards, checked, known, seen, previous, *, sleep=asyncio.sleep, max_scrolls=4):
    """Only collect existing IDs for independent validation, never new writes."""
    known, seen, previous = set(known), set(seen), set(previous)
    for step in range(max_scrolls + 1):
        await checked()
        data = await read_cards(page)
        ids = data.get('ordered_ids') or []
        current = set(ids)
        if not ids or not previous.intersection(current):
            return []
        anchors = [r for r in data.get('cards', [])
                   if r.get('review_id') in known and r.get('review_id') not in seen
                   and r.get('rating') in (1, 2, 3, 4, 5)
                   and (r.get('structured') or {}).get('image_urls')]
        if anchors:
            return anchors[:10]
        if step == max_scrolls:
            break
        last = ids[-1]
        if not re.fullmatch(r'\d{10,30}', last):
            return []
        loc = page.get_by_text(re.compile(r'^\s*리뷰\s*번호\s*[:：]?\s*' + re.escape(last) + r'\s*$')).filter(visible=True)
        if await loc.count() != 1:
            return []
        await checked()
        await loc.scroll_into_view_if_needed(timeout=5000)
        box = await loc.bounding_box()
        if not box:
            return []
        await page.mouse.move(box['x'] + box['width']/2, box['y'] + box['height']/2)
        await page.mouse.wheel(0, 650)
        previous = current
        await sleep(1)
    return []


async def store_with_extra_photo_evidence(rows, observed, known, anchor, store, collect, error_type):
    """Retry only a verified pre-write evidence failure. Keep all original checks."""
    try:
        return await store(rows, observed, [anchor]), False
    except error_type as error:
        if not photo_evidence_only_failure(error, rows):
            raise
        original = error
    extra = await collect(set(known), {r['review_id'] for r in observed}, {r['review_id'] for r in observed} | {anchor})
    if not extra:
        raise original
    allowed = set(known) - {r['review_id'] for r in observed}
    if any(r.get('review_id') not in allowed or not (r.get('structured') or {}).get('image_urls') for r in extra):
        raise original
    # Existing bridge rechecks owner, known IDs, matching fields and photo counts;
    # the only rows eligible for insert remain the original new rows.
    return await store(rows, list(observed) + extra, [anchor]), True
