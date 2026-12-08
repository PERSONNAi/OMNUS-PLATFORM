# Política de Dados, Privacidade e Git

1. **Escopo científico não clínico:** a OMNUS Platform v0.1 destina-se exclusivamente à pesquisa acadêmica e engenharia de modelos de linguagem. Não realiza diagnóstico, triagem clínica ou prescrição médica.
2. **Proteção de dados pessoais (LGPD / PHI):** nenhum dado individual de paciente é aceito, armazenado ou processado. Amostras textuais do corpus devem passar pela etapa de remoção de PII/PHI definida em `DATASHEET.md`.
3. **Processamento estritamente local:** arquivos importados na interface permanecem na memória e no `IndexedDB` do navegador do pesquisador, sem envio a APIs externas.
4. **Higiene do repositório Git:**
   - Nunca enviar dados brutos ou curados (`/data/`, `dados/`, `datasets/`), shards binários (`*.bin`), checkpoints/pesos (`*.pt`, `*.safetensors`) ou credenciais (`*.key`, `.env.*`, `credentials*.json`).
   - Fixtures de testes automatizados devem residir exclusivamente em `tests/fixtures/` com sufixo `.synthetic.*` e não podem ser importadas pelo código da interface (`src/`).
5. **Licenciamento comercial:** apenas fontes compatíveis com uso comercial sem cláusula `NC` ou `ND` são admitidas no inventário (`INVENTARIO_FONTES.md`).
