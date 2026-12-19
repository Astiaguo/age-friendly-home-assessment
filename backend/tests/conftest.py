import socket

import pytest

from src import trace_logger


@pytest.fixture(autouse=True)
def isolate(tmp_path, monkeypatch):
    monkeypatch.setattr(trace_logger, "LOG", tmp_path / "traces.jsonl")

    def offline(*args, **kwargs):
        pytest.fail("Unexpected network connection")

    monkeypatch.setattr(socket, "create_connection", offline)
    monkeypatch.setattr(socket, "getaddrinfo", offline)
