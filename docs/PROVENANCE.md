# Proveniência de Dados e Verificações

Todo valor numérico, textual ou estrutural exibido na interface utiliza o tipo `Value<T>` (`src/core/provenance/types.ts`) com um de quatro estados:

| Status | Símbolo | Borda na UI | Significado |
| :--- | :---: | :--- | :--- |
| `measured` | `■` | Sólida | Valor lido diretamente de um arquivo real importado pelo usuário no navegador. |
| `planned` | `□` | Tracejada | Parâmetro declarado no código ou documentação antes de execução real. |
| `derived` | `∑` | Pontilhada | Valor calculado determinísticamente por fórmula matemática exibida junto ao dado. |
| `absent` | `—` | Hairline | Nenhum dado disponível (estado vazio explícito; nunca é preenchido com médias ou curvas fictícias). |

## Verificações automáticas de integridade (`src/core/checks/integrity.ts`)

- **Consistência de `tokenizer_sha`:** compara `train_meta.json`, `val_meta.json` e o hash SHA-256 real de `tokenizer.json`.
- **Manifesto vs. shards gravados:** compara `train_tokens` e `val_tokens` do `data_manifest.json` com os tokens gravados.
- **Compatibilidade `uint16`:** verifica se o vocabulário não excede `65.535`.
- **Divisibilidade de cabeças de atenção:** verifica `n_embd % n_head === 0`.
- **Observações factuais da PoC 0.1:** ausência de codificação posicional declarada em `TransformerLM`, razão `80.019.456 / 20.000.000.000` (`0,40%`) de `SCHEDULE_TOKENS`, razão tokens/parâmetros e divergência entre os dois caminhos raiz declarados no notebook.
- **Conformidade comercial:** sinaliza como `crítico` qualquer documento JSONL importado com licença contendo `NC` ou `ND`.
