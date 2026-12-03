"""Development-only regression runner. No live server, printer or installation access."""
from pathlib import Path
import subprocess
import sys

BASE = Path(__file__).resolve().parent


def run(args, cwd=BASE):
    subprocess.run(args, cwd=cwd, check=True)


def main():
    # If executed in the repository, ensure the JS fixtures match the real web files.
    repo = BASE.parents[1]
    if (repo / 'index.html').is_file():
        for name in ('order-review-merge-v1490.js', 'order-review-ui-v1490.js'):
            if (repo / name).read_bytes() != (BASE / name).read_bytes():
                raise RuntimeError(f'Stale web regression fixture: {name}')
    run([sys.executable, '-m', 'py_compile', *sorted(p.name for p in BASE.glob('*.py'))])
    run([sys.executable, '-m', 'unittest', '-v', 'test_order_review_core', 'test_order_review_adapter'], BASE / 'legacy-prototype-tests')
    run([sys.executable, '-m', 'unittest', '-v', 'test_review_incremental', 'test_review_runtime', 'test_review_observer', 'test_uploader_integration', 'test_review_extra', 'test_review_transfer', 'test_review_history'])
    for name in ('order-review-merge-v1490.js', 'order-review-ui-v1490.js'):
        run(['node', '--check', name])
    run(['node', '--test', 'test_review_merge.js', 'test_review_ui.js'])
    print('Offline regression completed. Production PostgreSQL, browser and store PC not tested.', flush=True)


if __name__ == '__main__':
    main()
