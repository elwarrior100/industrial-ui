"""A leitura ao vivo partilhada: uma consulta por intervalo, seja qual for o número de browsers."""
import pytest

from app.main import Snapshot
from app.sources import SourceUnavailable


class Counting:
    def __init__(self, fail=False):
        self.calls, self.fail = 0, fail

    def snapshot(self):
        self.calls += 1
        if self.fail:
            raise SourceUnavailable("em baixo")
        return [], {"PUMP-01": "run"}, {"PUMP-01": False}


def test_many_readers_inside_the_ttl_make_one_query():
    t = [0.0]
    src = Counting()
    snap = Snapshot(src, ttl=1.0, clock=lambda: t[0])
    for _ in range(10):
        assert snap.get()["state"] == {"PUMP-01": "run"}
    assert src.calls == 1
    t[0] = 1.0
    snap.get()
    assert src.calls == 2


def test_an_error_is_remembered_for_the_ttl_too():
    t = [0.0]
    src = Counting(fail=True)
    snap = Snapshot(src, ttl=1.0, clock=lambda: t[0])
    for _ in range(3):
        with pytest.raises(SourceUnavailable):
            snap.get()
    assert src.calls == 1
