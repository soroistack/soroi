"""Turns spoken/clean pairs into per-word keep (0) / delete (1) labels.

Clean must be spoken minus whole words. Alignment runs from the right, so in
"tuesday, no wait, wednesday" the earlier words are the deleted ones.
Writes data/train.jsonl and data/eval.jsonl: {"words", "labels", "lang", "trap", "style"}.
"""
import glob, json, random, re, sys

EDGE = re.compile(r"^[^\w@]+|[^\w@]+$")


def key(word):
    return EDGE.sub("", word).lower()


def align(spoken, clean):
    words = spoken.split()
    target = [k for k in (key(w) for w in clean.split()) if k]
    labels = [0] * len(words)
    j = len(target) - 1
    for i in range(len(words) - 1, -1, -1):
        k = key(words[i])
        if not k:
            continue
        if j >= 0 and k == target[j]:
            j -= 1
        else:
            labels[i] = 1
    if j != -1:
        return None
    # A punctuation-only token between deleted words goes with them.
    for i, w in enumerate(words):
        if not key(w) and 0 < i < len(words) - 1 and labels[i - 1] and labels[i + 1]:
            labels[i] = 1
    return words, labels


def plain(words):
    """Android style: lower case, no sentence punctuation."""
    out = []
    for w in words:
        w = re.sub(r"[.,!?;:]+$", "", w).lower()
        out.append(w if w else "")
    return out


def main():
    random.seed(7)
    rows, bad = [], 0
    for path in sorted(glob.glob("data/raw/*.jsonl")):
        lang = "et" if "Estonian" in path else "en"
        for line in open(path, encoding="utf-8"):
            line = line.strip()
            if not line.startswith("{"):
                continue
            try:
                pair = json.loads(line)
                got = align(pair["spoken"], pair["clean"])
            except (json.JSONDecodeError, KeyError, TypeError):
                got = None
            if got is None:
                bad += 1
                continue
            words, labels = got
            rows.append({"words": words, "labels": labels, "lang": lang,
                         "trap": not any(labels), "clean": pair["clean"]})
    seen, unique = set(), []
    for r in rows:
        k = " ".join(r["words"])
        if k not in seen:
            seen.add(k)
            unique.append(r)
    random.shuffle(unique)
    cut = len(unique) // 10
    splits = {"eval": unique[:cut], "train": unique[cut:]}
    for name, part in splits.items():
        with open(f"data/{name}.jsonl", "w", encoding="utf-8") as f:
            for r in part:
                f.write(json.dumps({**r, "style": "punct"}, ensure_ascii=False) + "\n")
                pw = plain(r["words"])
                keep = [i for i, w in enumerate(pw) if w]
                f.write(json.dumps({**r, "words": [pw[i] for i in keep],
                                    "labels": [r["labels"][i] for i in keep],
                                    "style": "plain"}, ensure_ascii=False) + "\n")
    print(f"pairs {len(rows)} unique {len(unique)} rejected {bad} "
          f"train {len(splits['train'])} eval {len(splits['eval'])}", file=sys.stderr)


if __name__ == "__main__":
    main()
