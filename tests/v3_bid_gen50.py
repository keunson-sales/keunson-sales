# Offline validation: no access to the merchant portal or DB.
import importlib.util, pathlib, py_compile, sys, tempfile, types
from datetime import datetime, timezone, timedelta
ROOT=pathlib.Path(__file__).resolve().parents[1]
release=ROOT/'v3-updates'/'engine-releases'/'50'
with tempfile.TemporaryDirectory() as tmp:
    core=types.ModuleType('core')
    core.BASE=pathlib.Path(tmp)
    core.PilotError=type('PilotError',(Exception,),{})
    core.log=lambda *a,**k: None
    sys.modules['core']=core
    spec=importlib.util.spec_from_file_location('review_ops',release/'review_ops.py')
    ops=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(ops)
    for f in ('core.py','pilot.py','review_ops.py','release_selftest.py'):
        py_compile.compile(str(release/f),cfile=str(core.BASE/(f+'c')),doraise=True)
    py_compile.compile(str(ROOT/'v3-updates'/'tools'/'background-v3.py'),cfile=str(core.BASE/'launcher.pyc'),doraise=True)
    kst=timezone(timedelta(hours=9))
    schedule=[[{'time':'01:00','price':'370'},{'time':'16:30','price':'540'}] for _ in range(7)]
    revision='2026-12-15T00:00:00+09:00'
    now=datetime(2026,12,16,16,30,tzinfo=kst)
    assert ops.bid_due(schedule,revision,now)['price']==540
    assert ops.bid_due(schedule,revision,datetime(2026,12,16,1,0,tzinfo=kst))['price']==370
    assert ops.bid_due(schedule,revision,datetime(2026,12,16,16,29,tzinfo=kst)) is None
    assert ops.bid_due(schedule,now.isoformat(),now-timedelta(minutes=1)) is None
    fixture='우리가게클릭\n클릭당 희망 광고금액\n370원\n예산\n3,000,000원\n사용금액\n- 530,570원\n잔액 (잔액 비율)\n2,469,430원 (82%)'
    assert ops.bid_panel(fixture)['cpc']==370
    try:ops.bid_panel(fixture.replace('2,469,430','2,469,431'))
    except core.PilotError:pass
    else:raise AssertionError('inconsistent budget accepted')
    print('GEN50_OFFLINE_TEST_OK')
