# pass@k 与 pass^k 多轮一致性评测实验

纯 Python 3.10+ 标准库、零外部依赖，对比同一 4 步 Agent 任务在三种工程配置下，连续运行 `k=5` 次时的 `pass@k`（只要成一次）与 `pass^k`（次次稳定通过）落差。

## 运行命令

```bash
python3 examples/eval-pass-k/demo.py --mode prompt_only
python3 examples/eval-pass-k/demo.py --mode with_guardrails
python3 examples/eval-pass-k/demo.py --mode workflow_plus_contract
python3 -m unittest discover -s examples/eval-pass-k -p 'test_*.py'
```
