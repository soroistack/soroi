"""Cuts the tagger's vocabulary to English + Estonian, exports ONNX and quantizes it to int8.

usage: export.py <trained-dir> <out-dir> [min-count]
Writes <out-dir>/model.onnx (int8), tokenizer.json (cut) and labels.json.
"""
import collections, copy, json, os, sys
import pyarrow.parquet as pq
import torch
from tokenizers import Tokenizer
from transformers import AutoModelForTokenClassification, AutoTokenizer

SRC, OUT = sys.argv[1], sys.argv[2]
MIN_COUNT = int(sys.argv[3]) if len(sys.argv) > 3 else 5
CHARS = 40_000_000
os.makedirs(OUT, exist_ok=True)
torch.set_num_threads(12)

tok = AutoTokenizer.from_pretrained(SRC)
spec = json.loads(tok.backend_tokenizer.to_str())
vocab = spec["model"]["vocab"]
by_id = {i: t for t, i in vocab.items()}


def texts(path):
    got = 0
    for batch in pq.ParquetFile(path).iter_batches(batch_size=200, columns=["text"]):
        for text in batch.column(0).to_pylist():
            for para in text.split("\n"):
                if len(para) > 30:
                    got += len(para)
                    yield para[:2000]
            if got > CHARS:
                return


counts = collections.Counter()
if os.path.exists("corpus/counts.json"):
    counts.update({int(k): v for k, v in json.load(open("corpus/counts.json")).items()})
for path in [] if counts else ["corpus/20231101.et/train-00000-of-00001.parquet", "corpus/20231101.en/train-00000-of-00041.parquet"]:
    buf = []
    for t in texts(path):
        buf.append(t)
        if len(buf) == 2000:
            for ids in tok(buf, add_special_tokens=False)["input_ids"]:
                counts.update(ids)
            buf = []
    for ids in tok(buf, add_special_tokens=False)["input_ids"]:
        counts.update(ids)
    print(path, len(counts), file=sys.stderr)

json.dump(counts, open("corpus/counts.json", "w"))
keep = {i for i, c in counts.items() if c >= MIN_COUNT}
for line in open("data/train.jsonl", encoding="utf-8"):
    keep.update(tok(json.loads(line)["words"], is_split_into_words=True, add_special_tokens=False)["input_ids"])
keep.update(range(0, 5))  # pad, eos, bos, unk, mask
keep.update(vocab[f"<0x{b:02X}>"] for b in range(256) if f"<0x{b:02X}>" in vocab)

# Every kept token must be reachable: keep the two parts of the merge that builds it.
parts = {}
for m in spec["model"]["merges"]:
    a, b = m if isinstance(m, list) else m.split(" ", 1)
    if a in vocab and b in vocab and a + b in vocab:
        parts.setdefault(a + b, (a, b))
todo = list(keep)
while todo:
    t = by_id[todo.pop()]
    for p in parts.get(t, ()):
        if vocab[p] not in keep:
            keep.add(vocab[p])
            todo.append(vocab[p])

old_ids = sorted(keep)
new_id = {o: n for n, o in enumerate(old_ids)}
print(f"kept {len(old_ids)} of {len(vocab)} tokens", file=sys.stderr)

cut = copy.deepcopy(spec)
cut["model"]["vocab"] = {by_id[o]: n for o, n in new_id.items()}
kept_tokens = cut["model"]["vocab"]
merges = []
for m in spec["model"]["merges"]:
    a, b = m if isinstance(m, list) else m.split(" ", 1)
    if a in kept_tokens and b in kept_tokens and a + b in kept_tokens:
        merges.append([a, b])
cut["model"]["merges"] = merges
cut["added_tokens"] = [dict(t, id=new_id[t["id"]]) for t in spec["added_tokens"] if t["id"] in new_id]
for s in cut["post_processor"]["special_tokens"].values():
    s["ids"] = [new_id[i] for i in s["ids"]]
cut["truncation"] = None
cut["padding"] = None
with open(f"{OUT}/tokenizer.json", "w", encoding="utf-8") as f:
    json.dump(cut, f, ensure_ascii=False, separators=(",", ":"))
Tokenizer.from_file(f"{OUT}/tokenizer.json")  # fails loudly when the file is broken

model = AutoModelForTokenClassification.from_pretrained(SRC, attn_implementation="eager")
model.eval()
emb = model.model.embeddings.tok_embeddings
small = torch.nn.Embedding(len(old_ids), emb.embedding_dim, padding_idx=new_id[0])
small.weight.data = emb.weight.data[torch.tensor(old_ids)].clone()
model.model.embeddings.tok_embeddings = small
model.config.vocab_size = len(old_ids)


class Wrapper(torch.nn.Module):
    def __init__(self, m):
        super().__init__()
        self.m = m

    def forward(self, input_ids, attention_mask):
        return self.m(input_ids=input_ids, attention_mask=attention_mask).logits.softmax(-1)[..., 1]


ids = torch.tensor([[new_id[2], 10, 11, 12, new_id[1]]])
mask = torch.ones_like(ids)
fp32 = f"{OUT}/model-fp32.onnx"
torch.onnx.export(Wrapper(model), (ids, mask), fp32, input_names=["input_ids", "attention_mask"],
                  output_names=["delete"], dynamic_axes={"input_ids": {0: "b", 1: "t"},
                  "attention_mask": {0: "b", 1: "t"}, "delete": {0: "b", 1: "t"}}, opset_version=17, dynamo=False)

from onnxruntime.quantization import QuantType, quantize_dynamic
quantize_dynamic(fp32, f"{OUT}/model.onnx", weight_type=QuantType.QInt8)
os.remove(fp32)
json.dump({"bos": new_id[2], "eos": new_id[1], "pad": new_id[0]}, open(f"{OUT}/labels.json", "w"))
for f in sorted(os.listdir(OUT)):
    print(f, round(os.path.getsize(f"{OUT}/{f}") / 1e6, 1), "MB", file=sys.stderr)

# Compact tokenizer for the app: tokens by id, merges as [a, b] id pairs by rank.
order = [by_id[o] for o in old_ids]
compact = {
    "tokens": order,
    "merges": [[kept_tokens[a], kept_tokens[b]] for a, b in merges],
    "bos": new_id[2], "eos": new_id[1], "unk": new_id[3],
}
with open(f"{OUT}/cleanup-tokenizer.json", "w", encoding="utf-8") as f:
    json.dump(compact, f, ensure_ascii=False, separators=(",", ":"))
print("cleanup-tokenizer.json", round(os.path.getsize(f"{OUT}/cleanup-tokenizer.json") / 1e6, 1), "MB", file=sys.stderr)
