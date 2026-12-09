# 00 · Princípios

Estas regras valem para todas as decisões do projeto. Quando duas opções empatarem, elas desempatam. Os requisitos e as decisões citam os princípios pelo número.

A coluna **Origem** diz se o princípio é uma exigência do enunciado da Runflow ou uma escolha nossa compatível com ele. Os números de linha se referem ao README do enunciado.

| # | Princípio | O que significa | Origem | Onde aparece |
| - | --------- | --------------- | ------ | ------------ |
| 1 | **Entender antes de entregar** | Todo trecho de código deve ser explicável linha a linha. Não entra dependência ou abstração que não saibamos justificar | Enunciado: _"mais importante do que terminar rápido é entender o que você está fazendo"_ (linha 11) | Loop do agente feito à mão, web sem framework (D-04) |
| 2 | **Simples e completo vence complexo e incompleto** | O fluxo principal bem feito vem antes de qualquer extra | Enunciado: _"Preferimos uma solução simples e bem compreendida a uma complexa e incompleta"_ (linha 33) e _"Não é um concurso de engenharia"_ (linha 196) | RNF-05: sem banco, Docker ou testes E2E |
| 3 | **A spec vem antes do código** | Nenhuma tarefa existe sem um requisito. Toda mudança de comportamento começa atualizando a spec | Nosso. É o método de trabalho (SDD), compatível com _"queremos entender como você pensa"_ (linha 189) | Esta pasta `specs/` |
| 4 | **O LLM decide, o código executa** | O LLM escolhe qual ferramenta chamar e redige a resposta. Contas, filtros, validações e regras de negócio ficam no código, que é determinístico e testável | Nosso. O enunciado aceita filtrar _"via raciocínio ou tool"_ (linha 131), e escolhemos o caminho mais confiável | D-06 (filtro na API), RF-API-04.7 (total calculado pela API) |
| 5 | **Nunca inventar, nunca fingir** | Dados de produto e pedido só vêm de ferramentas. Uma ação não suportada é dita como não suportada | Enunciado: _"sem quebrar nem inventar dados"_ (linha 150) e _"sem 'fingir' que executou"_ (linha 157) | RF-AGT-05, D-10 (nunca assumir quantidade), D-11 |
| 6 | **Erro é dado, não exceção** | Falhas esperadas ("não encontrado", "sem estoque") são resultados normais, que voltam ao LLM para ele explicar. Exceção fica só para o inesperado | Enunciado: _"Tratamento de erros básico"_ (linha 109). O mecanismo de devolver o erro ao LLM é escolha nossa | RF-AGT-09, RF-API-06 |
| 7 | **Dinheiro em centavos** | Todo valor é inteiro, em centavos, no sistema inteiro. A formatação em R$ só acontece na hora de mostrar | Nosso. Boa prática que evita erro de arredondamento e não custa nada | RNF-04 |
| 8 | **Decisão documentada vale mais que decisão perfeita** | Na dúvida, escolher, registrar o motivo em [decisoes.md](decisoes.md) e seguir em frente. A spec serve ao projeto, não o contrário | Enunciado: _"a decisão documentada vale mais que a decisão perfeita"_ (linha 197) | Todo o `decisoes.md` |
