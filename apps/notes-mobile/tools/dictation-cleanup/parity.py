"""Dumps the cut tokenizer's ids for every eval word, for the TS parity check."""
import json, sys
from tokenizers import Tokenizer
tok = Tokenizer.from_file(f"{sys.argv[1]}/tokenizer.json")
seen = set()
with open(f"{sys.argv[1]}/ids.jsonl", "w", encoding="utf-8") as f:
    for line in open("data/eval.jsonl", encoding="utf-8"):
        for w in json.loads(line)["words"]:
            if w in seen: continue
            seen.add(w)
            f.write(json.dumps({"word": w, "ids": tok.encode([w], is_pretokenized=True, add_special_tokens=False).ids}, ensure_ascii=False) + "\n")
print(len(seen), "words")
