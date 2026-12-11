"""Klasifikasi teks pengeluaran -> akun pembukuan (lihat config/expense_accounts.json).

Tiga model dengan antarmuka yang sama:
- RuleBasedClassifier: baseline kata kunci per akun (tidak belajar dari data latih).
- NaiveBayesClassifier: multinomial Naive Bayes, bag-of-words, Laplace smoothing.
- SoftmaxClassifier: TF-IDF + regresi logistik multinomial (softmax), gradient descent numpy.

Semua dilatih dari list (teks, label) dan memberi label + probabilitas per kelas.
"""
from __future__ import annotations

import json
import re
from collections import Counter
from dataclasses import dataclass, field

import numpy as np

STOPWORDS = set("untuk dari via dan atau yang di ke tunai transfer bca qris toko cv".split())


def tokenize(text: str) -> list[str]:
    return [t for t in re.findall(r"[a-z]+", str(text).lower()) if t not in STOPWORDS]


@dataclass
class RuleBasedClassifier:
    """Cocokkan kata kunci akun (config/expense_accounts.json) langsung ke teks, tanpa belajar dari data."""
    keywords: dict[str, list[str]] = field(default_factory=dict)
    name: str = "rule_based"

    def fit(self, texts: list[str], labels: list[str]) -> "RuleBasedClassifier":
        self.classes_ = sorted(set(labels))
        self.fallback_ = Counter(labels).most_common(1)[0][0]
        self._kw_tokens = {label: [tokenize(kw) for kw in kws] for label, kws in self.keywords.items()}
        return self

    def _score(self, text: str) -> dict[str, float]:
        toks = set(tokenize(text))
        scores = {label: 0.0 for label in self.classes_}
        for label, kw_list in self._kw_tokens.items():
            scores[label] = sum(1.0 for kw_toks in kw_list if set(kw_toks) <= toks)
        return scores

    def predict_proba(self, text: str) -> dict[str, float]:
        scores = self._score(text)
        total = sum(scores.values())
        if total == 0:
            return {label: (1.0 if label == self.fallback_ else 0.0) for label in self.classes_}
        return {label: s / total for label, s in scores.items()}

    def predict(self, texts: list[str]) -> list[str]:
        out = []
        for t in texts:
            scores = self._score(t)
            best = max(scores.items(), key=lambda kv: kv[1])
            out.append(best[0] if best[1] > 0 else self.fallback_)
        return out


@dataclass
class NaiveBayesClassifier:
    alpha: float = 1.0
    name: str = "naive_bayes"

    def fit(self, texts: list[str], labels: list[str]) -> "NaiveBayesClassifier":
        self.classes_ = sorted(set(labels))
        docs = [tokenize(t) for t in texts]
        vocab = sorted({w for toks in docs for w in toks})
        self.vocab_, self.idx_ = vocab, {w: i for i, w in enumerate(vocab)}
        V, n = len(vocab), len(labels)
        counts = Counter(labels)
        word_counts = {c: np.zeros(V) for c in self.classes_}
        for toks, label in zip(docs, labels):
            for w in toks:
                word_counts[label][self.idx_[w]] += 1
        self.log_prior_ = {c: float(np.log(counts[c] / n)) for c in self.classes_}
        self.log_likelihood_ = {
            c: np.log((word_counts[c] + self.alpha) / (word_counts[c].sum() + self.alpha * V))
            for c in self.classes_
        }
        return self

    def _log_scores(self, text: str) -> dict[str, float]:
        idxs = [self.idx_[w] for w in tokenize(text) if w in self.idx_]
        return {c: self.log_prior_[c] + float(self.log_likelihood_[c][idxs].sum()) for c in self.classes_}

    def predict_proba(self, text: str) -> dict[str, float]:
        scores = self._log_scores(text)
        m = max(scores.values())
        exp = {c: np.exp(s - m) for c, s in scores.items()}
        z = sum(exp.values())
        return {c: v / z for c, v in exp.items()}

    def predict(self, texts: list[str]) -> list[str]:
        return [max(self._log_scores(t).items(), key=lambda kv: kv[1])[0] for t in texts]


@dataclass
class SoftmaxClassifier:
    """TF-IDF + regresi logistik multinomial, dilatih dengan gradient descent batch penuh."""
    lr: float = 0.5
    l2: float = 1e-4
    epochs: int = 400
    name: str = "logreg_tfidf"

    def _tfidf(self, docs: list[list[str]]) -> np.ndarray:
        X = np.zeros((len(docs), len(self.vocab_)))
        for i, toks in enumerate(docs):
            length = max(1, len(toks))
            for w, c in Counter(toks).items():
                j = self.idx_.get(w)
                if j is not None:
                    X[i, j] = (c / length) * self.idf_[j]
        return X

    def fit(self, texts: list[str], labels: list[str]) -> "SoftmaxClassifier":
        docs = [tokenize(t) for t in texts]
        vocab = sorted({w for toks in docs for w in toks})
        self.vocab_, self.idx_ = vocab, {w: i for i, w in enumerate(vocab)}
        n, V = len(texts), len(vocab)
        df = np.zeros(V)
        for toks in docs:
            for w in set(toks):
                df[self.idx_[w]] += 1
        self.idf_ = np.log((n + 1) / (df + 1)) + 1.0
        X = self._tfidf(docs)
        self.classes_ = sorted(set(labels))
        class_idx = {c: i for i, c in enumerate(self.classes_)}
        y = np.array([class_idx[label] for label in labels])
        K = len(self.classes_)
        self.W_, self.b_ = np.zeros((V, K)), np.zeros(K)
        Y = np.eye(K)[y]
        for _ in range(self.epochs):
            logits = X @ self.W_ + self.b_
            logits -= logits.max(axis=1, keepdims=True)
            probs = np.exp(logits)
            probs /= probs.sum(axis=1, keepdims=True)
            grad = (probs - Y) / n
            self.W_ -= self.lr * (X.T @ grad + self.l2 * self.W_)
            self.b_ -= self.lr * grad.sum(axis=0)
        return self

    def _proba_matrix(self, texts: list[str]) -> np.ndarray:
        X = self._tfidf([tokenize(t) for t in texts])
        logits = X @ self.W_ + self.b_
        logits -= logits.max(axis=1, keepdims=True)
        probs = np.exp(logits)
        return probs / probs.sum(axis=1, keepdims=True)

    def predict_proba(self, text: str) -> dict[str, float]:
        p = self._proba_matrix([text])[0]
        return {c: float(p[i]) for i, c in enumerate(self.classes_)}

    def predict(self, texts: list[str]) -> list[str]:
        probs = self._proba_matrix(texts)
        return [self.classes_[i] for i in probs.argmax(axis=1)]


def save_softmax(model: SoftmaxClassifier, path: str, meta: dict) -> None:
    """Simpan model pemenang tanpa pickle: semua ke JSON (vocab kecil, aman sebagai JSON)."""
    json.dump({**meta,
               "params": {"lr": model.lr, "l2": model.l2, "epochs": model.epochs},
               "vocab": model.vocab_, "idf": model.idf_.tolist(),
               "classes": model.classes_, "W": model.W_.tolist(), "b": model.b_.tolist()},
              open(path, "w"), ensure_ascii=False, indent=1)


def load_softmax(path: str) -> tuple[SoftmaxClassifier, dict]:
    meta = json.load(open(path, encoding="utf-8"))
    m = SoftmaxClassifier(**meta["params"])
    m.vocab_ = meta["vocab"]
    m.idx_ = {w: i for i, w in enumerate(m.vocab_)}
    m.idf_ = np.array(meta["idf"])
    m.classes_ = meta["classes"]
    m.W_ = np.array(meta["W"])
    m.b_ = np.array(meta["b"])
    return m, meta
