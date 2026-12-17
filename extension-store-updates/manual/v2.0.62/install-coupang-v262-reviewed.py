"""Manual V2.0.62 update. Reuses the installed, locked V2 staging/apply mechanism.
No browser termination, profile changes, scheduled task changes, or active channel changes.
Only 5 reviewed files are replaced; other managed bytes are taken from the verified local base.
"""
import hashlib
import json
import os
import re
import subprocess
import tempfile
import sys
from pathlib import Path

import updater as u

HOME = Path(__file__).resolve().parent
ROOT = Path(r'C:\KeunsonExtension')
V3_PROFILE = Path(os.environ['LOCALAPPDATA']) / 'KeunsonUnifiedV3' / 'profiles' / 'chromium'
SOURCE = 'dd1e101853f0fea84f35bd32530a30efab6926e5'
CANDIDATE = 'extension-store-updates/candidates/v2.0.62-kst-rollover/'
VIRTUAL = 'extension-store-updates/releases/0062/'
BASE = json.loads("[{\"name\":\"manifest.json\",\"path\":\"extension-store-updates/releases/0061/manifest.json\",\"size\":1369,\"sha256\":\"271ee2e0e85e66aae149eac32ea6f223b4cb4ac953fa66a3d80a76c76de6b4a1\"},{\"name\":\"pilot-worker.js\",\"path\":\"extension-store-updates/releases/0061/pilot-worker.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"pilot.html\",\"path\":\"extension-store-updates/releases/0061/pilot.html\",\"size\":1831,\"sha256\":\"8e125e65168b1b4e48abba89e06d74a9c8af2036d70eb6d159f836c1bbe591c6\"},{\"name\":\"reconnect-worker.js\",\"path\":\"extension-store-updates/releases/0061/reconnect-worker.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"review/relay.js\",\"path\":\"extension-store-updates/releases/0061/review/relay.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/prepared-tabs-options.js\",\"path\":\"extension-store-updates/releases/0061/store/prepared-tabs-options.js\",\"size\":3472,\"sha256\":\"551ff0cadb7d0dabb8b3bcb1021ae44735dfdf27df1209de05691109f9af0973\"},{\"name\":\"store-lifecycle.js\",\"path\":\"extension-store-updates/releases/0061/store-lifecycle.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/coupang-ad-v230.js\",\"path\":\"extension-store-updates/releases/0061/store/coupang-ad-v230.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/ads-worker.js\",\"path\":\"extension-store-updates/releases/0061/store/ads-worker.js\",\"size\":13266,\"sha256\":\"8a78d29badf222b253225ce40e31a3af2a3757e1b7defd661edc7c0cea78e398\"},{\"name\":\"store/mobile-worker.js\",\"path\":\"extension-store-updates/releases/0061/store/mobile-worker.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/status-ko-v231.js\",\"path\":\"extension-store-updates/releases/0061/store/status-ko-v231.js\",\"size\":7808,\"sha256\":\"82d8ea2be3d015fecfe14ca69309f28272385a4a14b707a25972da8282f97e25\"},{\"name\":\"store/pc-report-v231.js\",\"path\":\"extension-store-updates/releases/0061/store/pc-report-v231.js\",\"size\":7231,\"sha256\":\"f78eedb74ba4ef9127bbc7e1c7f4e8c990bee9d5e778553eb670010e8a12c303\"},{\"name\":\"store-lifecycle-v232.js\",\"path\":\"extension-store-updates/releases/0061/store-lifecycle-v232.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-v232.js\",\"path\":\"extension-store-updates/releases/0061/store/maintenance-v232.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-options-v232.js\",\"path\":\"extension-store-updates/releases/0061/store/maintenance-options-v232.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"background-v235.js\",\"path\":\"extension-store-updates/releases/0061/background-v235.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"pilot-worker-v234.js\",\"path\":\"extension-store-updates/releases/0061/pilot-worker-v234.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"reconnect-worker-v235.js\",\"path\":\"extension-store-updates/releases/0061/reconnect-worker-v235.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"review/auto-v235.js\",\"path\":\"extension-store-updates/releases/0061/review/auto-v235.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"review/background-v235.js\",\"path\":\"extension-store-updates/releases/0061/review/background-v235.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/coupang-ad-v234.js\",\"path\":\"extension-store-updates/releases/0061/store/coupang-ad-v234.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-options-v235.js\",\"path\":\"extension-store-updates/releases/0061/store/maintenance-options-v235.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-v235.js\",\"path\":\"extension-store-updates/releases/0061/store/maintenance-v235.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/review-worker-v234.js\",\"path\":\"extension-store-updates/releases/0061/store/review-worker-v234.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store-lifecycle-v235.js\",\"path\":\"extension-store-updates/releases/0061/store-lifecycle-v235.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"background-v234.js\",\"path\":\"extension-store-updates/releases/0061/background-v234.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"reconnect-worker-v234.js\",\"path\":\"extension-store-updates/releases/0061/reconnect-worker-v234.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"review/auto-v234.js\",\"path\":\"extension-store-updates/releases/0061/review/auto-v234.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"review/background-v234.js\",\"path\":\"extension-store-updates/releases/0061/review/background-v234.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-options-v234.js\",\"path\":\"extension-store-updates/releases/0061/store/maintenance-options-v234.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-v234.js\",\"path\":\"extension-store-updates/releases/0061/store/maintenance-v234.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store-lifecycle-v234.js\",\"path\":\"extension-store-updates/releases/0061/store-lifecycle-v234.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"reconnect-worker-v236.js\",\"path\":\"extension-store-updates/releases/0061/reconnect-worker-v236.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"background-v236.js\",\"path\":\"extension-store-updates/releases/0061/background-v236.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store-lifecycle-v236.js\",\"path\":\"extension-store-updates/releases/0061/store-lifecycle-v236.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"review/background-v236.js\",\"path\":\"extension-store-updates/releases/0061/review/background-v236.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/review-worker-v236.js\",\"path\":\"extension-store-updates/releases/0061/store/review-worker-v236.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/pc-report-v236.js\",\"path\":\"extension-store-updates/releases/0061/store/pc-report-v236.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-v236.js\",\"path\":\"extension-store-updates/releases/0061/store/maintenance-v236.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-options-v236.js\",\"path\":\"extension-store-updates/releases/0061/store/maintenance-options-v236.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"reconnect-worker-v237.js\",\"path\":\"extension-store-updates/releases/0061/reconnect-worker-v237.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"background-v237.js\",\"path\":\"extension-store-updates/releases/0061/background-v237.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store-lifecycle-v237.js\",\"path\":\"extension-store-updates/releases/0061/store-lifecycle-v237.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"review/background-v237.js\",\"path\":\"extension-store-updates/releases/0061/review/background-v237.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/review-worker-v237.js\",\"path\":\"extension-store-updates/releases/0061/store/review-worker-v237.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-v237.js\",\"path\":\"extension-store-updates/releases/0061/store/maintenance-v237.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-options-v237.js\",\"path\":\"extension-store-updates/releases/0061/store/maintenance-options-v237.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"reconnect-worker-v238.js\",\"path\":\"extension-store-updates/releases/0061/reconnect-worker-v238.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"background-v238.js\",\"path\":\"extension-store-updates/releases/0061/background-v238.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store-lifecycle-v238.js\",\"path\":\"extension-store-updates/releases/0061/store-lifecycle-v238.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-v238.js\",\"path\":\"extension-store-updates/releases/0061/store/maintenance-v238.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-options-v238.js\",\"path\":\"extension-store-updates/releases/0061/store/maintenance-options-v238.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"review/background-v238.js\",\"path\":\"extension-store-updates/releases/0061/review/background-v238.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/review-worker-v238.js\",\"path\":\"extension-store-updates/releases/0061/store/review-worker-v238.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"review/auto-v238.js\",\"path\":\"extension-store-updates/releases/0061/review/auto-v238.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"reconnect-worker-v239.js\",\"path\":\"extension-store-updates/releases/0061/reconnect-worker-v239.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"background-v239.js\",\"path\":\"extension-store-updates/releases/0061/background-v239.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store-lifecycle-v239.js\",\"path\":\"extension-store-updates/releases/0061/store-lifecycle-v239.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-v239.js\",\"path\":\"extension-store-updates/releases/0061/store/maintenance-v239.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-options-v239.js\",\"path\":\"extension-store-updates/releases/0061/store/maintenance-options-v239.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"review/background-v239.js\",\"path\":\"extension-store-updates/releases/0061/review/background-v239.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/review-worker-v239.js\",\"path\":\"extension-store-updates/releases/0061/store/review-worker-v239.js\",\"size\":11716,\"sha256\":\"f52061460fb75ae5fd6e068c338d3ac4ea7fb0c1d8e0d89fb2f75e659c305c65\"},{\"name\":\"store/baemin-bid-options-v240.js\",\"path\":\"extension-store-updates/releases/0061/store/baemin-bid-options-v240.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/baemin-bid-preview-v240.js\",\"path\":\"extension-store-updates/releases/0061/store/baemin-bid-preview-v240.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"background-v241.js\",\"path\":\"extension-store-updates/releases/0061/background-v241.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"reconnect-worker-v241.js\",\"path\":\"extension-store-updates/releases/0061/reconnect-worker-v241.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"review/background-v241.js\",\"path\":\"extension-store-updates/releases/0061/review/background-v241.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store-lifecycle-v241.js\",\"path\":\"extension-store-updates/releases/0061/store-lifecycle-v241.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-options-v241.js\",\"path\":\"extension-store-updates/releases/0061/store/maintenance-options-v241.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-v241.js\",\"path\":\"extension-store-updates/releases/0061/store/maintenance-v241.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"background-v242.js\",\"path\":\"extension-store-updates/releases/0061/background-v242.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"reconnect-worker-v242.js\",\"path\":\"extension-store-updates/releases/0061/reconnect-worker-v242.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"review/background-v242.js\",\"path\":\"extension-store-updates/releases/0061/review/background-v242.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store-lifecycle-v242.js\",\"path\":\"extension-store-updates/releases/0061/store-lifecycle-v242.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/baemin-bid-observer-v242.js\",\"path\":\"extension-store-updates/releases/0061/store/baemin-bid-observer-v242.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/baemin-bid-status-v242.js\",\"path\":\"extension-store-updates/releases/0061/store/baemin-bid-status-v242.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-options-v242.js\",\"path\":\"extension-store-updates/releases/0061/store/maintenance-options-v242.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-v242.js\",\"path\":\"extension-store-updates/releases/0061/store/maintenance-v242.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"background-v243.js\",\"path\":\"extension-store-updates/releases/0061/background-v243.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"reconnect-worker-v243.js\",\"path\":\"extension-store-updates/releases/0061/reconnect-worker-v243.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"review/background-v243.js\",\"path\":\"extension-store-updates/releases/0061/review/background-v243.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store-lifecycle-v243.js\",\"path\":\"extension-store-updates/releases/0061/store-lifecycle-v243.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/baemin-bid-auto-status-v243.js\",\"path\":\"extension-store-updates/releases/0061/store/baemin-bid-auto-status-v243.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/baemin-bid-auto-v243.js\",\"path\":\"extension-store-updates/releases/0061/store/baemin-bid-auto-v243.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-options-v243.js\",\"path\":\"extension-store-updates/releases/0061/store/maintenance-options-v243.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-v243.js\",\"path\":\"extension-store-updates/releases/0061/store/maintenance-v243.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"background-v244.js\",\"path\":\"extension-store-updates/releases/0061/background-v244.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"reconnect-worker-v244.js\",\"path\":\"extension-store-updates/releases/0061/reconnect-worker-v244.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"review/background-v244.js\",\"path\":\"extension-store-updates/releases/0061/review/background-v244.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store-lifecycle-v244.js\",\"path\":\"extension-store-updates/releases/0061/store-lifecycle-v244.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/baemin-bid-auto-status-v244.js\",\"path\":\"extension-store-updates/releases/0061/store/baemin-bid-auto-status-v244.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/baemin-bid-auto-v244.js\",\"path\":\"extension-store-updates/releases/0061/store/baemin-bid-auto-v244.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-options-v244.js\",\"path\":\"extension-store-updates/releases/0061/store/maintenance-options-v244.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-v244.js\",\"path\":\"extension-store-updates/releases/0061/store/maintenance-v244.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store-lifecycle-v246.js\",\"path\":\"extension-store-updates/releases/0061/store-lifecycle-v246.js\",\"size\":17526,\"sha256\":\"15ccd564c6c7c05f4839f5ae7220f4f8cb771c8ae35388f3edf5faa92fb148e0\"},{\"name\":\"reconnect-worker-v246.js\",\"path\":\"extension-store-updates/releases/0061/reconnect-worker-v246.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"background-v246.js\",\"path\":\"extension-store-updates/releases/0061/background-v246.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"review/background-v246.js\",\"path\":\"extension-store-updates/releases/0061/review/background-v246.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-v246.js\",\"path\":\"extension-store-updates/releases/0061/store/maintenance-v246.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/mobile-worker-v246.js\",\"path\":\"extension-store-updates/releases/0061/store/mobile-worker-v246.js\",\"size\":11201,\"sha256\":\"3e2b3b4874008e71a4c6ecdde217a365d925197aae809cff6771697ecee7bc75\"}]")
RELEASE = json.loads("{\"schema\":1,\"generation\":62,\"version\":\"2.0.62\",\"source_commit\":\"dd1e101853f0fea84f35bd32530a30efab6926e5\",\"files\":[{\"name\":\"manifest.json\",\"path\":\"extension-store-updates/releases/0062/manifest.json\",\"size\":1369,\"sha256\":\"a35df20d715b3ff11e871331e93c032e0fa610135a713c30ad95b1a6be5eac31\"},{\"name\":\"pilot-worker.js\",\"path\":\"extension-store-updates/releases/0062/pilot-worker.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"pilot.html\",\"path\":\"extension-store-updates/releases/0062/pilot.html\",\"size\":1831,\"sha256\":\"c890ad2bc7c4ff9ea38221abc53aec018b2c2675188b93b0e05a71cb62d57616\"},{\"name\":\"reconnect-worker.js\",\"path\":\"extension-store-updates/releases/0062/reconnect-worker.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"review/relay.js\",\"path\":\"extension-store-updates/releases/0062/review/relay.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/prepared-tabs-options.js\",\"path\":\"extension-store-updates/releases/0062/store/prepared-tabs-options.js\",\"size\":3472,\"sha256\":\"551ff0cadb7d0dabb8b3bcb1021ae44735dfdf27df1209de05691109f9af0973\"},{\"name\":\"store-lifecycle.js\",\"path\":\"extension-store-updates/releases/0062/store-lifecycle.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/coupang-ad-v230.js\",\"path\":\"extension-store-updates/releases/0062/store/coupang-ad-v230.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/ads-worker.js\",\"path\":\"extension-store-updates/releases/0062/store/ads-worker.js\",\"size\":14233,\"sha256\":\"5a32dfa1c2d8410f51c5c6ea426b6d92b79b43bf8f9c15895035634579932edc\"},{\"name\":\"store/mobile-worker.js\",\"path\":\"extension-store-updates/releases/0062/store/mobile-worker.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/status-ko-v231.js\",\"path\":\"extension-store-updates/releases/0062/store/status-ko-v231.js\",\"size\":7808,\"sha256\":\"82d8ea2be3d015fecfe14ca69309f28272385a4a14b707a25972da8282f97e25\"},{\"name\":\"store/pc-report-v231.js\",\"path\":\"extension-store-updates/releases/0062/store/pc-report-v231.js\",\"size\":7231,\"sha256\":\"f78eedb74ba4ef9127bbc7e1c7f4e8c990bee9d5e778553eb670010e8a12c303\"},{\"name\":\"store-lifecycle-v232.js\",\"path\":\"extension-store-updates/releases/0062/store-lifecycle-v232.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-v232.js\",\"path\":\"extension-store-updates/releases/0062/store/maintenance-v232.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-options-v232.js\",\"path\":\"extension-store-updates/releases/0062/store/maintenance-options-v232.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"background-v235.js\",\"path\":\"extension-store-updates/releases/0062/background-v235.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"pilot-worker-v234.js\",\"path\":\"extension-store-updates/releases/0062/pilot-worker-v234.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"reconnect-worker-v235.js\",\"path\":\"extension-store-updates/releases/0062/reconnect-worker-v235.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"review/auto-v235.js\",\"path\":\"extension-store-updates/releases/0062/review/auto-v235.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"review/background-v235.js\",\"path\":\"extension-store-updates/releases/0062/review/background-v235.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/coupang-ad-v234.js\",\"path\":\"extension-store-updates/releases/0062/store/coupang-ad-v234.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-options-v235.js\",\"path\":\"extension-store-updates/releases/0062/store/maintenance-options-v235.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-v235.js\",\"path\":\"extension-store-updates/releases/0062/store/maintenance-v235.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/review-worker-v234.js\",\"path\":\"extension-store-updates/releases/0062/store/review-worker-v234.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store-lifecycle-v235.js\",\"path\":\"extension-store-updates/releases/0062/store-lifecycle-v235.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"background-v234.js\",\"path\":\"extension-store-updates/releases/0062/background-v234.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"reconnect-worker-v234.js\",\"path\":\"extension-store-updates/releases/0062/reconnect-worker-v234.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"review/auto-v234.js\",\"path\":\"extension-store-updates/releases/0062/review/auto-v234.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"review/background-v234.js\",\"path\":\"extension-store-updates/releases/0062/review/background-v234.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-options-v234.js\",\"path\":\"extension-store-updates/releases/0062/store/maintenance-options-v234.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-v234.js\",\"path\":\"extension-store-updates/releases/0062/store/maintenance-v234.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store-lifecycle-v234.js\",\"path\":\"extension-store-updates/releases/0062/store-lifecycle-v234.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"reconnect-worker-v236.js\",\"path\":\"extension-store-updates/releases/0062/reconnect-worker-v236.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"background-v236.js\",\"path\":\"extension-store-updates/releases/0062/background-v236.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store-lifecycle-v236.js\",\"path\":\"extension-store-updates/releases/0062/store-lifecycle-v236.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"review/background-v236.js\",\"path\":\"extension-store-updates/releases/0062/review/background-v236.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/review-worker-v236.js\",\"path\":\"extension-store-updates/releases/0062/store/review-worker-v236.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/pc-report-v236.js\",\"path\":\"extension-store-updates/releases/0062/store/pc-report-v236.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-v236.js\",\"path\":\"extension-store-updates/releases/0062/store/maintenance-v236.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-options-v236.js\",\"path\":\"extension-store-updates/releases/0062/store/maintenance-options-v236.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"reconnect-worker-v237.js\",\"path\":\"extension-store-updates/releases/0062/reconnect-worker-v237.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"background-v237.js\",\"path\":\"extension-store-updates/releases/0062/background-v237.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store-lifecycle-v237.js\",\"path\":\"extension-store-updates/releases/0062/store-lifecycle-v237.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"review/background-v237.js\",\"path\":\"extension-store-updates/releases/0062/review/background-v237.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/review-worker-v237.js\",\"path\":\"extension-store-updates/releases/0062/store/review-worker-v237.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-v237.js\",\"path\":\"extension-store-updates/releases/0062/store/maintenance-v237.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-options-v237.js\",\"path\":\"extension-store-updates/releases/0062/store/maintenance-options-v237.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"reconnect-worker-v238.js\",\"path\":\"extension-store-updates/releases/0062/reconnect-worker-v238.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"background-v238.js\",\"path\":\"extension-store-updates/releases/0062/background-v238.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store-lifecycle-v238.js\",\"path\":\"extension-store-updates/releases/0062/store-lifecycle-v238.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-v238.js\",\"path\":\"extension-store-updates/releases/0062/store/maintenance-v238.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-options-v238.js\",\"path\":\"extension-store-updates/releases/0062/store/maintenance-options-v238.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"review/background-v238.js\",\"path\":\"extension-store-updates/releases/0062/review/background-v238.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/review-worker-v238.js\",\"path\":\"extension-store-updates/releases/0062/store/review-worker-v238.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"review/auto-v238.js\",\"path\":\"extension-store-updates/releases/0062/review/auto-v238.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"reconnect-worker-v239.js\",\"path\":\"extension-store-updates/releases/0062/reconnect-worker-v239.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"background-v239.js\",\"path\":\"extension-store-updates/releases/0062/background-v239.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store-lifecycle-v239.js\",\"path\":\"extension-store-updates/releases/0062/store-lifecycle-v239.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-v239.js\",\"path\":\"extension-store-updates/releases/0062/store/maintenance-v239.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-options-v239.js\",\"path\":\"extension-store-updates/releases/0062/store/maintenance-options-v239.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"review/background-v239.js\",\"path\":\"extension-store-updates/releases/0062/review/background-v239.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/review-worker-v239.js\",\"path\":\"extension-store-updates/releases/0062/store/review-worker-v239.js\",\"size\":11716,\"sha256\":\"f52061460fb75ae5fd6e068c338d3ac4ea7fb0c1d8e0d89fb2f75e659c305c65\"},{\"name\":\"store/baemin-bid-options-v240.js\",\"path\":\"extension-store-updates/releases/0062/store/baemin-bid-options-v240.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/baemin-bid-preview-v240.js\",\"path\":\"extension-store-updates/releases/0062/store/baemin-bid-preview-v240.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"background-v241.js\",\"path\":\"extension-store-updates/releases/0062/background-v241.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"reconnect-worker-v241.js\",\"path\":\"extension-store-updates/releases/0062/reconnect-worker-v241.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"review/background-v241.js\",\"path\":\"extension-store-updates/releases/0062/review/background-v241.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store-lifecycle-v241.js\",\"path\":\"extension-store-updates/releases/0062/store-lifecycle-v241.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-options-v241.js\",\"path\":\"extension-store-updates/releases/0062/store/maintenance-options-v241.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-v241.js\",\"path\":\"extension-store-updates/releases/0062/store/maintenance-v241.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"background-v242.js\",\"path\":\"extension-store-updates/releases/0062/background-v242.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"reconnect-worker-v242.js\",\"path\":\"extension-store-updates/releases/0062/reconnect-worker-v242.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"review/background-v242.js\",\"path\":\"extension-store-updates/releases/0062/review/background-v242.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store-lifecycle-v242.js\",\"path\":\"extension-store-updates/releases/0062/store-lifecycle-v242.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/baemin-bid-observer-v242.js\",\"path\":\"extension-store-updates/releases/0062/store/baemin-bid-observer-v242.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/baemin-bid-status-v242.js\",\"path\":\"extension-store-updates/releases/0062/store/baemin-bid-status-v242.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-options-v242.js\",\"path\":\"extension-store-updates/releases/0062/store/maintenance-options-v242.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-v242.js\",\"path\":\"extension-store-updates/releases/0062/store/maintenance-v242.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"background-v243.js\",\"path\":\"extension-store-updates/releases/0062/background-v243.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"reconnect-worker-v243.js\",\"path\":\"extension-store-updates/releases/0062/reconnect-worker-v243.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"review/background-v243.js\",\"path\":\"extension-store-updates/releases/0062/review/background-v243.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store-lifecycle-v243.js\",\"path\":\"extension-store-updates/releases/0062/store-lifecycle-v243.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/baemin-bid-auto-status-v243.js\",\"path\":\"extension-store-updates/releases/0062/store/baemin-bid-auto-status-v243.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/baemin-bid-auto-v243.js\",\"path\":\"extension-store-updates/releases/0062/store/baemin-bid-auto-v243.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-options-v243.js\",\"path\":\"extension-store-updates/releases/0062/store/maintenance-options-v243.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-v243.js\",\"path\":\"extension-store-updates/releases/0062/store/maintenance-v243.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"background-v244.js\",\"path\":\"extension-store-updates/releases/0062/background-v244.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"reconnect-worker-v244.js\",\"path\":\"extension-store-updates/releases/0062/reconnect-worker-v244.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"review/background-v244.js\",\"path\":\"extension-store-updates/releases/0062/review/background-v244.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store-lifecycle-v244.js\",\"path\":\"extension-store-updates/releases/0062/store-lifecycle-v244.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/baemin-bid-auto-status-v244.js\",\"path\":\"extension-store-updates/releases/0062/store/baemin-bid-auto-status-v244.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/baemin-bid-auto-v244.js\",\"path\":\"extension-store-updates/releases/0062/store/baemin-bid-auto-v244.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-options-v244.js\",\"path\":\"extension-store-updates/releases/0062/store/maintenance-options-v244.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-v244.js\",\"path\":\"extension-store-updates/releases/0062/store/maintenance-v244.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store-lifecycle-v246.js\",\"path\":\"extension-store-updates/releases/0062/store-lifecycle-v246.js\",\"size\":17526,\"sha256\":\"28d332a019dc629ae50493b760d053cf24d0c691f0259ddc4131e2ccaa347605\"},{\"name\":\"reconnect-worker-v246.js\",\"path\":\"extension-store-updates/releases/0062/reconnect-worker-v246.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"background-v246.js\",\"path\":\"extension-store-updates/releases/0062/background-v246.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"review/background-v246.js\",\"path\":\"extension-store-updates/releases/0062/review/background-v246.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/maintenance-v246.js\",\"path\":\"extension-store-updates/releases/0062/store/maintenance-v246.js\",\"size\":93,\"sha256\":\"4f869c518ec2f545e72fab8ba7e4153b8f3b0eaef353e50338033f3b9604cb71\"},{\"name\":\"store/mobile-worker-v246.js\",\"path\":\"extension-store-updates/releases/0062/store/mobile-worker-v246.js\",\"size\":11201,\"sha256\":\"c5d5ee6eeb30e987709b6e16f1a18def6394acb7f7b3769fa5a559d7ebde2cc2\"}]}")
CHANGED = ["manifest.json","pilot.html","store/ads-worker.js","store/mobile-worker-v246.js","store-lifecycle-v246.js"]
EXTENSION_ID = 'jeeaadmilfccjahpebjnmgnmghlimieo'

def v2_closed():
    """Fail closed unless every Chrome process is proven to belong to V3."""
    try:
        cmd = "$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[Text.Encoding]::UTF8; $p=@(Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Select-Object ProcessId,ParentProcessId,CommandLine); ConvertTo-Json -InputObject $p -Compress"
        r = subprocess.run(['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', cmd], capture_output=True, timeout=20, creationflags=0x08000000)
        if r.returncode or not r.stdout.strip():
            return False
        rows = json.loads(r.stdout.decode('utf-8-sig'))
        if not isinstance(rows, list):
            return False
        by_pid = {x['ProcessId']: x for x in rows}
        if len(by_pid) != len(rows):
            return False
        if not rows:
            return True
        roots = set()
        for x in rows:
            c = x.get('CommandLine') or ''
            if not c:
                return False
            if '--type=' not in c:
                m = re.search(r'(?:^|\s)"?--user-data-dir=(?:"([^"]+)"|([^"\s]+))"?', c, re.I)
                if not m or os.path.normcase(os.path.abspath(m.group(1) or m.group(2))) != os.path.normcase(str(V3_PROFILE)):
                    return False
                roots.add(x['ProcessId'])
        if not roots:
            return False
        for x in rows:
            pid = x['ProcessId']
            seen = set()
            while pid not in roots:
                if pid in seen or pid not in by_pid:
                    return False
                seen.add(pid)
                pid = by_pid[pid]['ParentProcessId']
        return True
    except Exception:
        return False



def verified_bytes(data, entry):
    if len(data) != entry['size'] or hashlib.sha256(data).hexdigest() != entry['sha256']:
        raise RuntimeError('Size/hash mismatch: ' + entry['name'])
    return data



REVIEW_NAME = 'review/coupang.js'
REVIEW_OLD = '6d911454a4208a478fdb878118ab6952bbdb4a34429d0a7e0212ca9fdbcf1a1a'
REVIEW_FIXED = 'ae17c699cd9183548d80d61d8cb0781257af42128f083119f4d88d9dc9ccff9d'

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


def reconcile_known_review_patch(state):
    # Only the specifically reviewed Dec 16 hotfix is accepted, and only
    # if its exact bytes can be independently reconstructed from the old backup.
    files = state['files']
    if not isinstance(files, dict) or files.get(REVIEW_NAME) not in (REVIEW_OLD, REVIEW_FIXED):
        raise RuntimeError('Unexpected review installation record')
    path = ROOT / REVIEW_NAME
    raw = path.read_bytes()
    actual = hashlib.sha256(raw).hexdigest()
    if actual == REVIEW_OLD and files[REVIEW_NAME] == REVIEW_OLD:
        return state
    if actual != REVIEW_FIXED or len(raw) != 21778:
        raise RuntimeError('Unrecognized review modification; no change made')
    backup = path.with_name('coupang.js.before-reply-range-' + REVIEW_OLD[:12] + '.bak')
    original = backup.read_bytes()
    if hashlib.sha256(original).hexdigest() != REVIEW_OLD:
        raise RuntimeError('Original review backup hash mismatch')
    bom = original.startswith(b'\xef\xbb\xbf')
    old_text = original.decode('utf-8-sig')
    fixed = patch(old_text)
    if fixed == old_text or patch(fixed) != fixed:
        raise RuntimeError('Review patch reconstruction failed')
    expected = (b'\xef\xbb\xbf' if bom else b'') + fixed.encode('utf-8')
    if raw != expected:
        raise RuntimeError('Review patch bytes differ from verified hotfix')
    corrected = dict(state, files=dict(files, **{REVIEW_NAME: REVIEW_FIXED}))
    # Keep the full verification: all tracked files, including this one.
    u.verify_files(ROOT, corrected['files'])
    if files[REVIEW_NAME] == REVIEW_FIXED:
        print('V2_REVIEW_HOTFIX_ALREADY_RECORDED', flush=True)
        return corrected
    if not v2_closed():
        raise RuntimeError('V2_OR_UNKNOWN_CHROME_RUNNING: close ordinary Chrome only; do not close V3')
    state_path = HOME / 'state.json'
    prior = state_path.read_bytes()
    if json.loads(prior.decode('utf-8-sig')) != state:
        raise RuntimeError('State changed during reconciliation')
    saved = HOME / 'state.before-v262-review-reconcile.json'
    if not saved.exists():
        with saved.open('xb') as f:
            f.write(prior)
            f.flush()
            os.fsync(f.fileno())
    if saved.read_bytes() != prior:
        raise RuntimeError('State backup differs; inspect before continuing')
    fd, name = tempfile.mkstemp(prefix='state-v262-', suffix='.tmp', dir=HOME)
    temp = Path(name)
    try:
        with os.fdopen(fd, 'wb') as f:
            f.write((json.dumps(corrected, ensure_ascii=True, indent=2) + '\n').encode('utf-8'))
            f.flush()
            os.fsync(f.fileno())
        if state_path.read_bytes() != prior or path.read_bytes() != raw or not v2_closed():
            raise RuntimeError('Installation changed during verification')
        os.replace(temp, state_path)
    finally:
        temp.unlink(missing_ok=True)
    if u.read_json(state_path) != corrected:
        raise RuntimeError('State reconciliation readback failed')
    print('V2_REVIEW_HOTFIX_VERIFIED_AND_RECORDED', flush=True)
    return corrected

def main():
    if Path(u.__file__).resolve().parent != HOME or HOME != Path(os.environ['LOCALAPPDATA']) / 'KeunsonExtensionAuto':
        raise RuntimeError('Run only from existing V2 updater folder')
    task = subprocess.run(['powershell.exe', '-NoProfile', '-NonInteractive', '-Command',
        "$ErrorActionPreference='Stop'; (Get-ScheduledTask -TaskName 'KeunsonExtensionUpdateV1').State.ToString()"],
        capture_output=True, timeout=20, creationflags=0x08000000)
    if task.returncode or task.stdout.strip() != b'Disabled':
        raise RuntimeError('Old automatic updater must remain disabled')
    with u.lock(HOME):
        state = u.read_json(HOME / 'state.json')
        cfg = u.read_json(HOME / 'store-config.json')
        if Path(state['root']).resolve() != ROOT.resolve() or Path(cfg['root']).resolve() != ROOT.resolve() or cfg['profile'] != 'Default' or cfg.get('extension_id') != EXTENSION_ID:
            raise RuntimeError('Unexpected V2 installation/profile/extension ID')
        if (HOME / 'transaction.json').exists() or (HOME / 'pending.json').exists():
            raise RuntimeError('Existing update transaction/pending release: inspect first')
        if (state['generation'], state['version']) == (62, '2.0.62'):
            u.verify_files(ROOT, state['files'])
            for f in RELEASE['files']:
                verified_bytes((ROOT / f['name']).read_bytes(), f)
            print('V2_ALREADY_INSTALLED 2.0.62')
            return
        if (state['generation'], state['version']) != (61, '2.0.61'):
            raise RuntimeError('Expected V2.0.61')
        if not v2_closed():
            raise RuntimeError('V2_OR_UNKNOWN_CHROME_RUNNING: close ordinary Chrome only; do not close V3')
        state = reconcile_known_review_patch(state)
        u.verify_files(ROOT, state['files'])
        base = {f['name']: f for f in BASE}
        target = {f['name']: f for f in RELEASE['files']}
        if len(base) != len(BASE) or len(target) != len(RELEASE['files']) or set(base) != set(target) or not set(CHANGED) <= set(target):
            raise RuntimeError('Package file set mismatch')
        if not v2_closed():
            raise RuntimeError('V2_OR_UNKNOWN_CHROME_RUNNING: close ordinary Chrome only; do not close V3')
        # Verify the precise baseline before staging; other locally installed files
        # remain subject to the original updater's own copy/backup policy.
        for f in BASE:
            verified_bytes((ROOT / f['name']).read_bytes(), f)
        u.CHANNEL = 'extension-store-updates/'
        raw = json.dumps(RELEASE, ensure_ascii=True).encode('utf-8')
        m = u.parse_release(raw, state)
        if not m or (m['generation'], m['version'], m['source_commit']) != (62, '2.0.62', SOURCE):
            raise RuntimeError('Unexpected release')
        staged_bytes = {}
        for name in CHANGED:
            f = target[name]
            if not 0 < f['size'] <= u.MAX_FILE:
                raise RuntimeError('Invalid candidate size: ' + name)
            staged_bytes[name] = verified_bytes(u.fetch(u.REPO + SOURCE + '/' + CANDIDATE + name, u.MAX_FILE), f)
        old_manifest = json.loads((ROOT / 'manifest.json').read_bytes())
        new_manifest = json.loads(staged_bytes['manifest.json'])
        if old_manifest.get('version') != '2.0.61' or new_manifest.get('version') != '2.0.62' or dict(old_manifest, version='2.0.62') != new_manifest:
            raise RuntimeError('Manifest change beyond version')
        u.check_manifest(old_manifest, new_manifest, '2.0.62')
        # The virtual release path is only an adapter for the existing updater;
        # the five new files come from the pinned candidate, and the unchanged
        # files come from the verified local installation. No old channel fetch.
        def pinned_download(url, max_bytes):
            if url == u.REPO + 'main/' + u.CHANNEL + 'manifest.json':
                if len(raw) > max_bytes:
                    raise RuntimeError('Manifest size limit')
                return raw
            prefix = u.REPO + SOURCE + '/' + VIRTUAL
            if not url.startswith(prefix):
                raise RuntimeError('Unexpected download location')
            name = url[len(prefix):]
            if name not in target:
                raise RuntimeError('Unexpected file: ' + name)
            data = staged_bytes[name] if name in staged_bytes else (ROOT / name).read_bytes()
            if len(data) > max_bytes:
                raise RuntimeError('File size limit: ' + name)
            return verified_bytes(data, target[name])
        try:
            staged = u.stage(HOME, state, download=pinned_download)
            if staged != m:
                raise RuntimeError('Candidate staging mismatch')
            print('V2_CANDIDATE_HASHES_VERIFIED', flush=True)
            if not u.apply(HOME, state, staged, closed=v2_closed):
                raise RuntimeError('V2 reopened before swap; installation stopped')
            (HOME / 'pending.json').unlink(missing_ok=True)
            current = u.read_json(HOME / 'state.json')
            u.verify_files(ROOT, current['files'])
            if (current['generation'], current['version']) != (62, '2.0.62'):
                raise RuntimeError('Version not verified')
            for f in RELEASE['files']:
                verified_bytes((ROOT / f['name']).read_bytes(), f)
            print('V2_INSTALL_VERIFIED 2.0.62', flush=True)
        finally:
            if not (HOME / 'transaction.json').exists():
                (HOME / 'pending.json').unlink(missing_ok=True)


if __name__ == '__main__':
    try:
        main()
    except Exception as e:
        print('V2_INSTALL_STOPPED:', str(e), file=sys.stderr)
        sys.exit(1)
