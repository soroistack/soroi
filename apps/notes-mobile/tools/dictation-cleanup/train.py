"""Fine-tunes mmBERT-small as a per-word keep/delete tagger on CPU.

The first sub-token of each word carries the word's label; the others are ignored.
"""
import json, math, random, sys, time
import torch
from transformers import AutoModelForTokenClassification, AutoTokenizer

BASE = "jhu-clsp/mmBERT-small"
OUT = sys.argv[1] if len(sys.argv) > 1 else "out/tagger"
EPOCHS = int(sys.argv[2]) if len(sys.argv) > 2 else 4
torch.set_num_threads(12)
torch.manual_seed(7)
random.seed(7)

tok = AutoTokenizer.from_pretrained(BASE)


def load(name):
    return [json.loads(l) for l in open(f"data/{name}.jsonl", encoding="utf-8")]


def encode(rows):
    enc = tok([r["words"] for r in rows], is_split_into_words=True, truncation=True,
              max_length=160, padding=True, return_tensors="pt")
    labels = torch.full(enc["input_ids"].shape, -100)
    for b, r in enumerate(rows):
        prev = None
        for t, w in enumerate(enc.word_ids(b)):
            if w is not None and w != prev:
                labels[b, t] = r["labels"][w]
            prev = w
    return enc, labels


def predict(model, rows, batch=64):
    """Per-word delete probabilities for each row."""
    model.eval()
    out = []
    with torch.no_grad():
        for i in range(0, len(rows), batch):
            part = rows[i:i + batch]
            enc, _ = encode(part)
            probs = model(input_ids=enc["input_ids"], attention_mask=enc["attention_mask"]).logits.softmax(-1)[..., 1]
            for b, r in enumerate(part):
                p, prev = [0.0] * len(r["words"]), None
                for t, w in enumerate(enc.word_ids(b)):
                    if w is not None and w != prev:
                        p[w] = probs[b, t].item()
                    prev = w
                out.append(p)
    return out


def report(rows, probs, threshold=0.5):
    groups = {}
    for r, p in zip(rows, probs):
        pred = [int(x > threshold) for x in p]
        for g in ("all", r["lang"], f'{r["lang"]}-{r["style"]}'):
            s = groups.setdefault(g, {"n": 0, "exact": 0, "tp": 0, "fp": 0, "fn": 0, "traps": 0, "trap_hit": 0})
            s["n"] += 1
            s["exact"] += pred == r["labels"]
            s["tp"] += sum(a and b for a, b in zip(pred, r["labels"]))
            s["fp"] += sum(a and not b for a, b in zip(pred, r["labels"]))
            s["fn"] += sum(b and not a for a, b in zip(pred, r["labels"]))
            if r["trap"]:
                s["traps"] += 1
                s["trap_hit"] += any(pred)
    for g, s in groups.items():
        prec = s["tp"] / max(1, s["tp"] + s["fp"])
        rec = s["tp"] / max(1, s["tp"] + s["fn"])
        print(f'{g:10} n={s["n"]:4} exact={s["exact"] / s["n"]:.3f} del_prec={prec:.3f} del_rec={rec:.3f} '
              f'traps_touched={s["trap_hit"]}/{s["traps"]}')


def main():
    train, evals = load("train"), load("eval")
    model = AutoModelForTokenClassification.from_pretrained(BASE, num_labels=2)
    opt = torch.optim.AdamW(model.parameters(), lr=8e-5, weight_decay=0.01)
    batch = 32
    steps = EPOCHS * math.ceil(len(train) / batch)
    sched = torch.optim.lr_scheduler.LambdaLR(
        opt, lambda s: min(1.0, s / (0.06 * steps)) * max(0.0, (steps - s) / steps))
    step, start = 0, time.time()
    for epoch in range(EPOCHS):
        model.train()
        random.shuffle(train)
        # Similar lengths per batch keep padding small.
        chunks = [train[i:i + batch * 8] for i in range(0, len(train), batch * 8)]
        batches = []
        for c in chunks:
            c.sort(key=lambda r: len(r["words"]))
            batches += [c[i:i + batch] for i in range(0, len(c), batch)]
        random.shuffle(batches)
        for part in batches:
            enc, labels = encode(part)
            loss = model(input_ids=enc["input_ids"], attention_mask=enc["attention_mask"], labels=labels).loss
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            opt.step(); sched.step(); opt.zero_grad()
            step += 1
            if step % 20 == 0:
                print(f"epoch {epoch} step {step}/{steps} loss {loss.item():.4f} {time.time() - start:.0f}s", flush=True)
        report(evals, predict(model, evals))
    model.save_pretrained(OUT)
    tok.save_pretrained(OUT)


if __name__ == "__main__":
    main()
