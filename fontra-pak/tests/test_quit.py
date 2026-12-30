import multiprocessing
import sys
import time

import pytest

pytest.importorskip("PyQt6")

from FontraPakMain import waitForFonts


def saveSlowly(fontsAreSaved):
    time.sleep(1)
    fontsAreSaved.set()
    time.sleep(60)


def crash(fontsAreSaved):
    sys.exit(1)


@pytest.mark.parametrize(
    "target, timeout, expected",
    [(saveSlowly, 60, True), (saveSlowly, 0, False), (crash, 60, False)],
)
def test_waitForFonts(target, timeout, expected):
    fontsAreSaved = multiprocessing.Event()
    process = multiprocessing.Process(target=target, args=(fontsAreSaved,))
    process.start()
    try:
        startTime = time.monotonic()
        assert waitForFonts(process, fontsAreSaved, timeout) == expected
        assert time.monotonic() - startTime < 30
    finally:
        process.terminate()
        process.join()
