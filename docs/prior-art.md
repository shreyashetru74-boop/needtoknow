# Prior art

Splitting work between a local model and a cloud model to protect private data is an active research area. NeedToKnow does not claim the idea is new. Related work we know of:

- **PAPILLON** (Siyan Li et al., 2024): a locally hosted model acts as a privacy-conscious proxy that queries a cloud LLM on the user's behalf, with a benchmark of prompts containing personal information (PUPA).
- **CoGenesis**: keeps personal context local and sends a general task instruction to the cloud model.
- **Minions**: keeps long contexts local while a cloud model decomposes the task into simpler subtasks for the local model.
- **ConfusionPrompt**: protects privacy by decomposing a prompt into smaller sub-prompts.

## What this project adds

This is a finished product built on Firebase AI Logic hybrid inference that anyone can use today:
- a visible Split View showing what stayed on the device and the exact sentence sent
- a fail-closed leak guard with deterministic checks beside a model audit
- an offline queue and a knowledge-card cache that reduces cloud calls
- a Scorecard where the cloud supplies only estimated ranges for clause names and the browser places the user's values
- measured evaluation, a red-team self-test, and honest known limits
