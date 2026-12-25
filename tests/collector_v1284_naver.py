import pathlib, py_compile, sys
root=pathlib.Path(__file__).resolve().parents[1]/'collector-updates'/'releases'/'0026'
for p in root.glob('*.py'):
    py_compile.compile(str(p),doraise=True)
sys.path.insert(0,str(root))
import KeunsonUpload_V1_7 as up
sep='-'*42
lines=['픽업번호 : 99',sep,'유형 : 포장주문','주문접수시간 : 2020-01-01 00:00:00',sep,'메뉴            수량    금액',sep,'[1인 세트] 예시 메뉴   1    12,000','+예시튀김4p                              ',' + 예시옵션                  1         0',sep,'합계                                12,000',sep]
raw='\n'.join(lines).encode('cp949')
expected=[dict(name='[1인 세트] 예시 메뉴+예시튀김4p',quantity=1,amount=12000,options=[dict(name='예시옵션',quantity=1,amount=0)])]
assert up.extract_items(raw,'naver',12000)==expected
normal=raw.replace('+예시튀김4p                              \n'.encode('cp949'),b'')
assert up.extract_items(normal,'naver',12000)[0]['name']=='[1인 세트] 예시 메뉴'
for invalid,amount in [(raw,12001),(raw.replace('[1인 세트]'.encode('cp949'),'[일반 메뉴]'.encode('cp949')),12000),(raw.replace('+예시튀김4p'.encode('cp949'),'+ 예시튀김4p'.encode('cp949')),12000),(raw+b'\n'+'취소'.encode('cp949'),12000)]:
    try:up.extract_items(invalid,'naver',amount)
    except ValueError:pass
    else:raise AssertionError('ambiguous receipt accepted')
print('PASS: full release compile, wrapped Naver set, original receipt path, fail-closed ambiguity and total checks')

# Run independent release regression checks in a clean interpreter.
import subprocess
subprocess.run([sys.executable, str(pathlib.Path(__file__).with_name('collector_v1285_ddangyo.py'))],check=True)
