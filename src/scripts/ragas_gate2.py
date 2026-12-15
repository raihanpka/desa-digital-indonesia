"""Gate 2: skor RAGAS dari berkas JSONL keluaran `npm run eval:gate2 -- --dump`.

Penilai dan embedding lewat OpenRouter (API kompatibel OpenAI), dikonfigurasi dari env:
  OPENROUTER_API_KEY, JUDGE_MODEL (mis. deepseek-v4-flash id di OpenRouter),
  EMBEDDING_MODEL, OPENROUTER_BASE_URL (bawaan https://openrouter.ai/api/v1).
Hanya kueri grounded yang dinilai. Context Recall dihitung bila baris memuat `reference`.

Usage: python src/scripts/ragas_gate2.py eval/answers.jsonl [--baseline eval/baseline-ragas.json] [--write-baseline] [--dry]
Exit 1 bila ada metrik turun lebih dari 5% relatif terhadap acuan.
"""
import json, os, sys, warnings
warnings.filterwarnings("ignore")
from dotenv import load_dotenv

load_dotenv(".env.local")
MAX_DROP = 0.05


def load(path):
    rows = [json.loads(l) for l in open(path, encoding="utf-8") if l.strip()]
    return [r for r in rows if r["type"] == "grounded" and r["contexts"]]


def main():
    args = sys.argv[1:]
    if not args:
        sys.exit(__doc__)
    path = args[0]
    flag = lambda f: f in args
    opt = lambda f, d=None: args[args.index(f) + 1] if f in args else d
    rows = load(path)
    with_ref = all(r.get("reference") for r in rows) and rows
    print(f"{len(rows)} kueri grounded dinilai. Context Recall: {'ya' if with_ref else 'tidak (tanpa reference)'}")
    if flag("--dry"):
        return

    from ragas import EvaluationDataset, SingleTurnSample, evaluate
    from ragas.embeddings import LangchainEmbeddingsWrapper
    from ragas.llms import LangchainLLMWrapper
    from ragas.metrics import Faithfulness, LLMContextPrecisionWithoutReference, LLMContextRecall, ResponseRelevancy
    from ragas.run_config import RunConfig
    from langchain_openai import ChatOpenAI, OpenAIEmbeddings

    key = os.environ["OPENROUTER_API_KEY"]
    base = os.getenv("OPENROUTER_BASE_URL", "https://openrouter.ai/api/v1")
    llm = LangchainLLMWrapper(ChatOpenAI(model=os.environ["JUDGE_MODEL"], api_key=key, base_url=base, temperature=0))
    emb = LangchainEmbeddingsWrapper(OpenAIEmbeddings(model=os.environ["EMBEDDING_MODEL"], api_key=key, base_url=base))

    samples = [SingleTurnSample(user_input=r["question"], response=r["answer"], retrieved_contexts=r["contexts"],
                                reference=r.get("reference")) for r in rows]
    metrics = [Faithfulness(), ResponseRelevancy(), LLMContextPrecisionWithoutReference()]
    if with_ref:
        metrics.append(LLMContextRecall())
    res = evaluate(EvaluationDataset(samples=samples), metrics=metrics, llm=llm, embeddings=emb,
                   run_config=RunConfig(max_workers=1))
    df = res.to_pandas()
    scores = {c: float(df[c].mean()) for c in df.columns if c not in ("user_input", "response", "retrieved_contexts", "reference")}
    print(json.dumps(scores))

    bpath = opt("--baseline", "eval/baseline-ragas.json")
    if flag("--write-baseline"):
        json.dump({"scores": scores}, open(bpath, "w"), indent=2)
        return
    base_scores = json.load(open(bpath))["scores"]
    blocked = False
    for name, b in base_scores.items():
        c = scores.get(name)
        drop = (b - c) / b if (c is not None and b > 0) else (None if c is None else 0)
        ok = drop is not None and drop <= MAX_DROP
        blocked |= not ok
        print(f"{name}: acuan {b:.3f} sekarang {c} turun {drop} {'OK' if ok else 'BLOCKED'}")
    print("BLOCKED" if blocked else "PASSED")
    sys.exit(1 if blocked else 0)


main()
