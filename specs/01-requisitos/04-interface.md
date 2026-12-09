# Requisitos: Interface de conversa

> Requisitos · parte 4 de 6. Os IDs `D-xx` estão em [decisoes.md](../decisoes.md).

## RF-UI-01 · Um só Lino para as duas interfaces

1. A página web e o terminal DEVEM conversar com o mesmo Lino: mesmo comportamento, mesmas ferramentas e mesmas regras. A interface só mostra a conversa, não decide nada. _(D-04)_

## RF-UI-02 · Chat web

1. DEVE existir uma página web onde o cliente digita mensagens e vê as respostas do Lino em formato de conversa.
2. Cada aba aberta DEVE ser uma conversa independente. _(RF-AGT-03.3)_
3. Enquanto o Lino responde, a página DEVE mostrar que ele está pensando e NÃO DEVE permitir enviar outra mensagem.
4. Em cada resposta, a página DEVE mostrar quais ferramentas o Lino chamou (ex.: `get_product(3)`).
5. SE o servidor ou o LLM estiverem fora do ar, a página DEVE mostrar uma mensagem compreensível e deixar o cliente tentar de novo.
6. DEVE haver um botão "Nova conversa". Ele limpa a tela e começa uma conversa do zero, e o Lino esquece o que foi dito antes. _(D-12)_

## RF-UI-03 · Chat no terminal

1. DEVE permitir conversar com o Lino em vários turnos pelo terminal.
2. DEVE ter um comando para sair (`sair`).
3. Em cada resposta, o terminal DEVE mostrar quais ferramentas o Lino chamou. _(D-14)_
4. SE o LLM ou a API estiverem fora do ar, o terminal DEVE mostrar uma mensagem compreensível e continuar aceitando mensagens.
