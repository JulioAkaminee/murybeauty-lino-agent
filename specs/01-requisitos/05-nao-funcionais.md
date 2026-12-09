# Requisitos não funcionais

> Requisitos · parte 5 de 6. Os IDs `D-xx` estão em [decisoes.md](../decisoes.md).

Requisitos funcionais dizem **o que** o sistema faz. Os não funcionais dizem **como ele precisa ser**: tecnologia, organização, segurança e facilidade de uso.

| ID | Requisito | Origem |
| -- | --------- | ------ |
| RNF-01 | Node.js com TypeScript em modo estrito | Enunciado (TS preferido) |
| RNF-02 | API mock, ferramentas, agente e interfaces em módulos separados | Enunciado |
| RNF-03 | A chave do LLM fica só no `.env`. O `.env.example` vai para o Git, o `.env` nunca | Enunciado |
| RNF-04 | Todo valor em dinheiro é inteiro, em centavos | Princípio 7 |
| RNF-05 | Sem banco de dados, Docker, microsserviços, testes E2E ou framework de frontend | Enunciado e D-04 |
| RNF-06 | Para rodar basta `npm install`, preencher o `.env` e no máximo 2 comandos, todos no README | Facilitar a avaliação |
| RNF-07 | Cada chamada à API da loja e cada ferramenta executada aparece no log do servidor | Acompanhar o que o agente faz, para depurar e para a demo |
| RNF-08 | Nomes no código em inglês (como as tools do enunciado). Comentários, documentação e conversa em português | D-13 |
