import pathlib, py_compile, sys
root=pathlib.Path(__file__).resolve().parents[1]/'collector-updates'/'releases'/'0029'
for p in root.glob('*.py'):
    py_compile.compile(str(p),doraise=True)
sys.path.insert(0,str(root))
import KeunsonUpload_V1_7 as up
sep='-'*42
def raw(option_lines, printed='25,300'):
    lines=['[땡겨요] 땡배달 전표 (고객용)','주문번호 D99A01-ABCD2','주문일시 2099.01.01 12:34',sep,'메뉴명                      수량      금액',sep,'[2~3인 세트] 예시 메뉴 선      1    '+printed,'택 닭강정','└ 기본(19,900원)','└ 순한맛 예시','└ 땅콩 주세요 (OOOOO)','└ 치킨무 제외','└ 음료 추가(2,000원)','└ 떡 10p(500','원)']+option_lines+['','배달비                                   0',sep,'주문합계                            '+printed,sep]
    return '\n'.join(lines).encode('cp949')
for opt in [['└ 만두 10개 추가(2',',900원)'],['└ 만두 10개 추가(2,','900원)'],['└ 만두 10개 추가(2,900원)']]:
    items=up.extract_items(raw(opt),'ddangyo',25300)
    assert len(items)==1 and items[0]['amount']==19900
    assert [o['amount'] for o in items[0]['options']]==[0,0,0,0,2000,500,2900]
    assert items[0]['options'][-1]['name']=='만두 10개 추가'
for bad,gross in [(raw(['└ 만두 10개 추가(2',',900원)']),25301),(raw(['└ 만두 10개 추가(2,90원)']),25300),(raw(['└ 만두 10개 추가(2 900원)']),25300)]:
    try:up.extract_items(bad,'ddangyo',gross)
    except ValueError:pass
    else:raise AssertionError('invalid price or total accepted')
print('PASS: full release compile, Ddangyo wrapped comma before/after, normal, malformed and mismatch')
