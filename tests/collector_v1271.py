import hashlib, pathlib, sqlite3, tempfile, sys, types, importlib.util, py_compile
root=pathlib.Path(__file__).resolve().parents[1]/'collector-updates'/'releases'/'0020'
for p in root.glob('*.py'):
    py_compile.compile(str(p),doraise=True)
sys.path.insert(0,str(root))
import KeunsonCapture_V1_3 as cap
# Store-only platform module is intentionally not remotely replaced. Stub its interface for pure parser tests.
extra=types.ModuleType('KeunsonCapture_V1_7')
extra.scan=lambda *a: []
extra.parse=lambda *a: (_ for _ in ()).throw(ValueError('stub'))
sys.modules[extra.__name__]=extra
import KeunsonUpload_V1_7 as up
assert cap.baemin_region_v127(['배달주소:','권선동'])=='권선동'
assert cap.baemin_region_v127(['배달주소:권선동'])=='권선동'
assert cap.baemin_region_v127(['배달주소:권선동123']) is None
notice='분리배달(알뜰·한집배달)\n------------------------------------------\n분리 포장된 주문이에요. (1/2)\n빠진 상품/음식이 없는지 확인해 주세요.\n------------------------------------------\n배달번호: 1234ABCD\n주문번호: ABCD\n\n\f'.encode('cp949')
assert cap.split_delivery_notice_v127(notice)
assert not cap.split_delivery_notice_v127(notice+'주문금액 1000'.encode('cp949'))
receipt='[고객용]\n배달 주문전표\n주문번호: A B C D\n결제방식: 결제완료\n배달주소: 권선동\n주문금액  1  20,400\n할인금액 -5,000\n총 결제금액 15,400\n배달팁 0\n주문번호: TTEST000ABCD\n주문일시: 2026. 12. 8 오전 7:39:38\n'.encode('cp949')
row=cap.parse(receipt)
assert row[3:]==(20400,5000,15400,0,'권선동'),row
assert cap.parse(receipt.replace('배달주소: 권선동'.encode('cp949'),'배달주소:\n권선동'.encode('cp949')))==row
try:cap.parse(notice)
except ValueError as e:assert str(e)=='non_sale_split_notice'
else:raise AssertionError('notice recognized as sales')
with tempfile.TemporaryDirectory() as td:
    p=pathlib.Path(td);(p/'spool'/'Baemin').mkdir(parents=True)
    filename='20261208-073941-test.prn';(p/'spool'/'Baemin'/filename).write_bytes(receipt)
    db=sqlite3.connect(':memory:')
    db.execute('CREATE TABLE orders(order_id TEXT PRIMARY KEY,ordered_at TEXT,kind TEXT,gross INTEGER,discount INTEGER,paid INTEGER,tip INTEGER,region TEXT)')
    db.execute('CREATE TABLE processed(hash TEXT PRIMARY KEY,filename TEXT,status TEXT)')
    db.execute('CREATE TABLE baemin_region_repair_v127(order_id TEXT PRIMARY KEY)')
    db.execute('CREATE TABLE baemin_region_cursor_v127(id INTEGER PRIMARY KEY,cursor INTEGER,high INTEGER)')
    db.execute('INSERT INTO orders VALUES (?,?,?,?,?,?,?,?)',row[:7]+(None,))
    db.execute('INSERT INTO processed VALUES (?,?,?)',(hashlib.sha256(receipt).hexdigest(),filename,'saved'));db.commit()
    cap.repair_regions_v127(p,db)
    assert db.execute('SELECT * FROM orders').fetchone()==row
    cap.repair_regions_v127(p,db)
    assert db.execute('SELECT count(*) FROM orders').fetchone()[0]==1
    assert db.execute('SELECT count(*) FROM baemin_region_repair_v127').fetchone()[0]==1
    n='20261208-000117-test.prn';(p/'spool'/'Baemin'/n).write_bytes(notice)
    assert up.verified_split_notice_v127(p,n,hashlib.sha256(notice).hexdigest())
    assert not up.verified_split_notice_v127(p,n,'0'*64)
print('PASS: full Python compile, legacy/new address, notice exclusion, exact local region replay and hash verification')
