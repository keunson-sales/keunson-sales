import pathlib, py_compile, sys
root=pathlib.Path(__file__).resolve().parents[1]/'collector-updates'/'releases'/'0027'
for p in root.glob('*.py'):
    py_compile.compile(str(p),doraise=True)
sys.path.insert(0,str(root))
import KeunsonUpload_V1_7 as up
import KeunsonCapture_V1_7 as cap
sep='-'*42
lines=['[땡겨요] 포장 전표 (고객용)','주문번호 D99A01-ABCD2','주문일시 2099.01.01 12:34',sep,'메뉴명          수량       금액',sep,'예시 메뉴       1       26,400',sep,'주문합계                    26,400',sep]
def raw(xs):return '\n'.join(xs).encode('cp949')
row,reprint=up.parse_extra(raw(lines),'ddangyo')
assert (row['kind'],row['gross'],row['total'],row['paid'],row['tip'],row['delivery_base'],reprint)==('포장',26400,26400,26400,0,0,False)
assert cap.parse(raw(lines),'ddangyo')==(row,reprint)
normal=lines[:-1]+['배달비 0',sep]
assert up.parse_extra(raw(normal),'ddangyo')[0]['gross']==26400
delivery=[lines[0].replace('포장','가게배달')]+lines[1:]
assert up.parse_extra(raw(delivery[:-1]+['배달비 2,400',sep]),'ddangyo')[0]['gross']==24000
for invalid in [delivery, [lines[0].replace('고객용','매장용')]+lines[1:],lines+['쿠폰 1000'],lines+['취소'],lines+['재출력'],lines+['주문번호 D99A01-ABCD3'],lines+['주문합계 26,400'],[x.replace('주문합계                    26,400','주문합계                    26,401') for x in lines],lines+['배달료 1,000'],lines[:4]+lines[5:]]:
    try:up.parse_extra(raw(invalid),'ddangyo')
    except ValueError:pass
    else:raise AssertionError('ambiguous pickup accepted: '+str(invalid))
print('PASS: Ddangyo pickup absent fee, legacy delivery, duplicate/discount/cancel/mismatch fail-closed')
