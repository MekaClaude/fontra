import pytest


@pytest.fixture(autouse=True)
def historyInTemporaryFolder(tmp_path_factory, monkeypatch):
    """The tests must not write in the history folder of whoever runs them."""
    monkeypatch.setenv(
        "FONTRA_MCP_HISTORY", str(tmp_path_factory.mktemp("mcp-history"))
    )
