# Dictation cleanup model

Makes the on-device model that the phone app uses to remove filler words, restarts and spoken corrections from dictation (`src/features/dictation/cleanup`). English and Estonian.

The model reads each word and says keep or delete. It never writes new words, so it cannot change what was said or answer it.

- Base: `jhu-clsp/mmBERT-small` (MIT), fine-tuned for token classification.
- Vocabulary cut to the tokens English and Estonian Wikipedia use (85k of 256k), plus the byte tokens, so any character still works.
- Exported to ONNX and quantized to int8.

## Steps

Run from this folder. Python 3.12 with `torch`, `transformers`, `onnx`, `onnxruntime`, `pyarrow`, `huggingface_hub`.

1. `data/raw/*.jsonl` holds the training pairs (`{"spoken", "clean"}`), written by Claude with `prompt.txt` and `gen.sh` (one call per topic in `topics.txt` and language). Add more with `./gen.sh Estonian "<topic>" "punctuated sentences with capitals" 60 data/raw/<n>-Estonian.jsonl`.
2. `python prep.py` aligns each pair to keep/delete labels and writes `data/train.jsonl` and `data/eval.jsonl`, each with a lower-case copy without punctuation (Android style).
3. `python train.py out/tagger 4` trains on CPU (about 15 minutes on 16 cores) and prints accuracy on the eval set after each epoch.
4. Download the English and Estonian Wikipedia parquet shards of `wikimedia/wikipedia` (`20231101.et`, `20231101.en` part 0) into `corpus/`, then `python export.py out/tagger out/onnx 40` writes `model.onnx`, `cleanup-tokenizer.json` (for the app) and `tokenizer.json`.
5. `python parity.py out/onnx` and `npm i --prefix harness onnxruntime-node tsx` once, then `npx --prefix harness tsx harness/run.mts out/onnx data/eval.jsonl out/onnx/ids.jsonl` run the app's TypeScript code on the model. Tokenizer parity must be 100%.
6. Upload `model.onnx` and `cleanup-tokenizer.json` to a new GitHub release `dictation-cleanup-<n>`, then set `VERSION` and the byte sizes in `src/features/dictation/cleanup/model.ts`.
