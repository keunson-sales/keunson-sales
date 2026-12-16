"""Local, bounded patch for the original UTF-8 Coupang review adapter in V2.0.61."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(r"C:\KeunsonExtension")
MARKER = "// KS_CP_REPLY_RECENT_RANGE_FIX_1"

def patch(s):
    if MARKER in s:
        if s.count("await cpRemoteRecentRange(guard)") != 1:
            raise RuntimeError("PATCH_MARKER_INCONSISTENT")
        return s

    # Copy the existing, verified portal date-picker sequence without rewriting Korean labels.
    start = "checkStore();const date=document.querySelector('input[name=\"startDate\"]');"
    end = "if(automatic)return cpReadRecentPages(day);"
    latest = s.index("async function latest(automatic=false)")
    begin = s.index(start, latest)
    finish = s.index(end, begin)
    fragment = s[begin:finish]
    if len(fragment) > 5000 or "const day=new Date(a)" not in fragment or "query[0].click()" not in fragment or "options[0].click()" not in fragment:
        raise RuntimeError("DATE_PICKER_SOURCE_UNVERIFIED")
    fragment = fragment.replace("cpCheckAccess();", "guard();").replace("trigger.click();", "guard();trigger.click();").replace("options[0].click();", "guard();options[0].click();").replace("query[0].click();", "guard();query[0].click();")
    helper = (
        "\n" + MARKER + "\n"
        "async function cpRemoteRecentRange(guard){"
        + fragment
        + "guard();const endDay=new Date(b).toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});"
        "if(Number(document.querySelector('input[name=\"startDate\"]')?.value)!==a||Number(document.querySelector('input[name=\"endDate\"]')?.value)!==b||rows().map(parse).some(r=>r.review_date>endDay))throw Error('REPLY_DATE_RANGE_UNVERIFIED');"
        "return {day,endDay};}\n"
    )
    loc = s.index("async function cpRemoteRegister(items,expires)")
    s = s[:loc] + helper + s[loc:]
    loc = s.index("async function cpRemoteRegister(items,expires)")
    endloc = s.index("chrome.runtime.onMessage.addListener", loc)
    target = s[loc:endloc]
    old = "running=true;stop=false;try{await ready;guard();if(active()!==1)"
    new = (
        "running=true;stop=false;try{await ready;guard();phase='SELECT_REVIEW_RANGE';"
        "const range=await cpRemoteRecentRange(guard);"
        "if(items.some(x=>{const day=x.id.split(':')[3];return day<range.day||day>range.endDay;}))"
        "throw Error('REPLY_TARGET_OUTSIDE_VERIFIED_RECENT_WEEK');"
        "guard();if(active()!==1)"
    )
    if target.count(old) != 1:
        raise RuntimeError("REGISTER_ENTRY_UNVERIFIED")
    target = target.replace(old, new)
    old = "for(const row of rows()){guard();const item=parse(row),r=pending.get(item.review_key);if(!r)continue;"
    new = (
        "const pageKeys=rows().map(parse).map(x=>x.review_key);"
        "for(const id of pageKeys){guard();const r=pending.get(id);if(!r)continue;"
        "const row=rows().find(el=>parse(el).review_key===id);"
        "if(!row)throw Error('REPLY_TARGET_CHANGED');const item=parse(row);"
    )
    if target.count(old) != 1:
        raise RuntimeError("REGISTER_ROW_LOOP_UNVERIFIED")
    target = target.replace(old, new)
    if target.count("await nextPage()") != 1:
        raise RuntimeError("REGISTER_PAGINATION_UNVERIFIED")
    target = target.replace("await nextPage()", "await nextPage(guard)")
    s = s[:loc] + target + s[endloc:]
    loc = s.index("async function nextPage(){")
    endloc = s.index("extra.querySelector('#ks-c-register')", loc)
    paging = s[loc:endloc]
    if paging.count("await sleep(300);target.click();") != 1 or paging.count("await sleep(300);const now=signature();") != 1:
        raise RuntimeError("NEXT_PAGE_SOURCE_UNVERIFIED")
    paging = paging.replace("async function nextPage(){", "async function nextPage(guard=cpCheckAccess){guard();", 1)
    paging = paging.replace("await sleep(300);target.click();", "await sleep(300);guard();target.click();", 1)
    paging = paging.replace("await sleep(300);const now=signature();", "await sleep(300);guard();const now=signature();", 1)
    s = s[:loc] + paging + s[endloc:]
    return s

def main():
    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8-sig"))
    if manifest.get("version") != "2.0.61":
        raise RuntimeError("EXPECTED_V2_0_61")
    path = ROOT / "review" / "coupang.js"
    raw = path.read_bytes()
    bom = raw.startswith(b"\xef\xbb\xbf")
    original = raw.decode("utf-8-sig")
    if "\ufffd" in original:
        raise RuntimeError("SOURCE_ENCODING_INVALID")
    fixed = patch(original)
    if fixed == original:
        print("CP_REPLY_RANGE_ALREADY_PATCHED")
        return
    if patch(fixed) != fixed:
        raise RuntimeError("PATCH_IDEMPOTENCE_FAILED")
    content = (b"\xef\xbb\xbf" if bom else b"") + fixed.encode("utf-8")
    backup = path.with_name("coupang.js.before-reply-range-" + hashlib.sha256(raw).hexdigest()[:12] + ".bak")
    if not backup.exists():
        backup.write_bytes(raw)
    if backup.read_bytes() != raw:
        raise RuntimeError("BACKUP_VERIFICATION_FAILED")
    fd, name = tempfile.mkstemp(prefix="coupang-reply-range-", suffix=".js", dir=path.parent)
    os.close(fd)
    temp = Path(name)
    try:
        temp.write_bytes(content)
        node = shutil.which("node")
        if node:
            subprocess.run([node, "--check", str(temp)], check=True)
        else:
            print("NODE_SYNTAX_CHECK_NOT_AVAILABLE")
        if path.read_bytes() != raw:
            raise RuntimeError("SOURCE_CHANGED_DURING_PATCH")
        os.replace(temp, path)
        if path.read_bytes() != content:
            os.replace(backup, path)
            raise RuntimeError("PATCH_WRITE_VERIFICATION_FAILED")
        print("CP_REPLY_RANGE_PATCHED")
        print("Backup:", backup)
        print("SHA256:", hashlib.sha256(content).hexdigest())
        print("Reload the Coupang V2 extension once; do not submit unresolved jobs again.")
    finally:
        temp.unlink(missing_ok=True)

if __name__ == "__main__":
    main()
