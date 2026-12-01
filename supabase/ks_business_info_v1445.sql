-- V14.45: one private table; no storage bucket, polling or realtime.
create table if not exists public.ks_business_info (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 fingerprint text not null check(length(fingerprint)<=128),
 original_text text not null check(length(original_text)<=60000),
 analysis jsonb not null check(jsonb_typeof(analysis)='object' and octet_length(analysis::text)<=16000),
 created_at timestamptz not null default now(),
 unique(user_id,fingerprint)
);
alter table public.ks_business_info enable row level security;
revoke all on public.ks_business_info from anon;
grant select,insert,update,delete on public.ks_business_info to authenticated;
drop policy if exists ks_info_owner on public.ks_business_info;
create policy ks_info_owner on public.ks_business_info for all to authenticated using(auth.uid()=user_id) with check(auth.uid()=user_id);
-- Seed confirmed notices without Gemini calls. Safe to rerun without overwriting edits.
insert into public.ks_business_info(user_id,fingerprint,original_text,analysis)
select id,'hq-broadcast-202612','큰손닭강정 본사 안내: SBS Biz 성공의 정석, 꾼. 본방송 2026-12-05 13시, 재방송 2026-12-06 19시. 유튜브 공개일 미정. 본사 100% 지원.',
'{"title":"SBS Biz 브랜드 홍보 방송","source":"큰손닭강정 본사","category":"브랜드 홍보","scope":"전체 가맹점","start":"2026-12-05","end":"2026-12-13","ongoing":false,"summary":"본사 지원 방송 홍보. 유튜브 공개일 미정. 방송 이후 효과는 가설.","sales":"up","profit":"unknown","areas":["매출 예측","인력","마케팅"],"events":[{"date":"2026-12-05","time":"13:00","title":"SBS Biz 본방송"},{"date":"2026-12-06","time":"19:00","title":"SBS Biz 재방송"}]}'::jsonb
from auth.users where lower(email)='fcorea@naver.com' on conflict(user_id,fingerprint) do nothing;
insert into public.ks_business_info(user_id,fingerprint,original_text,analysis)
select id,'baemin-tip-20261201','배민 2026-11-23 공지: 2026-12-01부터 점주 부담 배민배달 배달팁 할인을 중개이용료 및 결제정산수수료 산정 대상에서 제외. 주문금액 할인 및 가게배달 배달팁 할인은 기존대로 제외. 예: 주문 20,000원, 주문할인 1,000원, 배달팁 할인 2,000원: 기준액 19,000원에서 17,000원으로 변경. 원문 약관 https://terms.baemin.com/content/BIZ_BAEMIN_1_584/2026-12-01T00:00',
'{"title":"배민배달 배달팁 할인 수수료 미부과","source":"배달의민족","category":"수수료 정책","scope":"배민배달 이용 음식배달 파트너","announced":"2026-11-23","start":"2026-12-01","end":null,"ongoing":true,"summary":"점주 부담 배달팁 할인도 중개·결제정산 수수료 기준에서 제외. 실제 할인액과 요율 확인 필요. 매출 직접 증가는 미확인.","sales":"unknown","profit":"up","areas":["정산","손익"],"events":[{"date":"2026-12-01","time":"","title":"배민 수수료 정책 변경"}]}'::jsonb
from auth.users where lower(email)='fcorea@naver.com' on conflict(user_id,fingerprint) do nothing;
