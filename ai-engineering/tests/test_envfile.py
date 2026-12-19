import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from envfile import load_env, parse_env  # noqa: E402


def test_parse_basic_comments_blank_and_export():
    text = "# komentar\n\nA=1\nexport B=dua\n  C = tiga  \n"
    assert parse_env(text) == {"A": "1", "B": "dua", "C": "tiga"}


def test_quotes_and_inline_comments():
    text = 'A="nilai # bukan komentar"\nB=\'x y\'\nC=nilai # komentar\nD=abc#tanpa-spasi\n'
    assert parse_env(text) == {"A": "nilai # bukan komentar", "B": "x y", "C": "nilai", "D": "abc#tanpa-spasi"}


def test_empty_values_and_bad_lines_are_ignored():
    text = "KOSONG=\nTANPA_SAMA\n=tanpa_nama\n1BAD=x\nOK=y\n"
    assert parse_env(text) == {"OK": "y"}


def test_load_env_does_not_override_existing(tmp_path, monkeypatch):
    f = tmp_path / ".env"
    f.write_text("ENVTEST_A=dari-berkas\nENVTEST_B=baru\n")
    monkeypatch.setenv("ENVTEST_A", "dari-shell")
    monkeypatch.delenv("ENVTEST_B", raising=False)
    try:
        assert load_env(f) == ["ENVTEST_B"]
        assert os.environ["ENVTEST_A"] == "dari-shell"
        assert os.environ["ENVTEST_B"] == "baru"
    finally:
        os.environ.pop("ENVTEST_B", None)


def test_missing_file_is_fine(tmp_path):
    assert load_env(tmp_path / "tidak-ada.env") == []
