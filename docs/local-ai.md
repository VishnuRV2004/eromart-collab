# Video analysis and local sales recaps

The supplied clip runs 45.96 seconds. The timeline comes from the on-screen captions and graphics.

| Time | What the clip shows | What the evidence supports |
| --- | --- | --- |
| 00:00–00:08 | A shrinking orange character, a microSD card labelled Claude and a chart claiming 94% retention on software engineering | The opening uses Claude as a visual analogy. PrismML compared Bonsai 2.5 with its Qwen3.8-27B FP16 baseline. SWE-bench Verified was 75.6 versus 80.6 in the publisher's evaluation. The 94% is a ratio of those scores. |
| 00:08–00:17 | Bonsai 2.5 branding, a coding session, a graphics card and a stack of RAM | The clip contrasts local inference with larger hardware requirements. Fit and speed still depend on the model file, runtime, context, and free RAM or VRAM. |
| 00:17–00:27 | Weights illustrated as −1, 0 and +1, followed by a 27B parameter model shrinking roughly 9× | These are ternary weights. The 5.93 GB PTQ1_0 file is about 9.1× smaller than the 53.8 GB FP16 weights. Scales and other tensors add storage overhead. Model weights are only part of runtime memory. |
| 00:27–00:39 | Local coding, bug fixing, document analysis and an unplugged model API | The clip demonstrates the idea of running inference without a cloud service. Model quality, external tools and runtime networking must be evaluated separately. The POS pilot uses a read-only aggregate report with no tools supplied to the model. |
| 00:39–00:46 | Phone imagery, a GGUF download and an Apache 2.0 badge | The model card lists Apache 2.0 for the weights. Phone support depends on the model variant and runtime. PrismML's earlier iPhone claim was for its 1-bit Bonsai 27B release and does not establish support for this particular 2.5 ternary GGUF on an arbitrary iPhone. |

Sources: [PrismML’s Bonsai 2.5 release and benchmark tables](https://prismml.com/news/bonsai-2-5-27b), [Bonsai 2.5 GGUF model card](https://huggingface.co/prism-ml/Ternary-Bonsai-2.5-27B-GGUF), and [PrismML’s earlier 1-bit Bonsai 27B release](https://prismml.com/news/bonsai-27b).

## Sizing for a Windows register

The 27B variant's 5.93 GB model file exceeds a 4 GiB GPU's VRAM before adding runtime buffers. CPU inference or partial GPU offload could use system RAM, but throughput and memory while billing need to be measured. A 2B or 4B Bonsai-family model is a smaller candidate for the sales recap. [PrismML Bonsai 2 family](https://prismml.com/news/bonsai-2-family)

## Local AI setup

1. Obtain a text-capable GGUF and the matching [llama.cpp server](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md). For Bonsai 2.5, the publisher documents stock llama.cpp **b11556 or later** for the Q2_0 pack. PTQ1_0 and PQ2_0 require the matching PrismML build.
2. Run the local model server with a small context and thinking mode off. Example PowerShell command for a current llama.cpp build and a compatible file.

   ```powershell
   llama-server.exe -m 'C:\Models\your-model.gguf' --alias eromart-local --host 127.0.0.1 --port 8080 -c 4096 -np 1 --reasoning off
   ```

3. Start Eromart with the same model alias. Run this from the repository folder in a separate PowerShell terminal. Stop an existing Eromart process on port 4173 first.

   ```powershell
   $env:EROMART_LOCAL_AI_MODEL = 'eromart-local'
   $env:EROMART_LOCAL_AI_PORT = '8080'
   npm start
   ```

4. Open **Reports**, select a range with paid receipts and choose **Draft sales recap**. The recap includes only the selected dates, receipt count, gross sales, tax and totals by payment method. Verify the AI draft against the ledger.

Setting EROMART_LOCAL_AI_MODEL enables the feature. The upstream address is the loopback address, with a configurable port and redirects disabled. The model and its runtime are installed separately. Billing, receipt history, and CSV export can run without the model server. The runtime controls its own logging.
