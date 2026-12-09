import { randomUUID } from 'node:crypto';
import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline/promises';
import { sendMessage } from '../agent/loop.js';
import { getAgentConfig } from '../config.js';

/** Interface de linha de comando para conversar com o Lino (RF-UI-03, D-14). */
async function runCli(): Promise<void> {
  try {
    getAgentConfig();
  } catch (err) {
    console.error(`[erro] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }

  const conversationId = randomUUID();
  const rl = createInterface({ input: stdin, output: stdout });

  console.log('Lino · MuryBeauty — digite "sair" para encerrar.');

  try {
    while (true) {
      let line: string;
      try {
        line = await rl.question('\nVocê: ');
      } catch {
        break;
      }

      const message = line.trim();
      if (message.length === 0) continue;

      if (message.toLowerCase() === 'sair') {
        console.log('Lino: Até logo! Quando precisar da MuryBeauty, estarei por aqui.');
        break;
      }

      console.log('Lino está pensando...');
      try {
        const { reply, toolsCalled } = await sendMessage(conversationId, message);
        const toolsSummary =
          toolsCalled.length > 0 ? toolsCalled.map((t) => t.display).join(', ') : 'nenhuma';
        console.log(`[ferramentas] ${toolsSummary}`);
        console.log(`Lino: ${reply}`);
      } catch (err) {
        const detail = err instanceof Error ? err.message : 'erro desconhecido';
        console.error(`[erro] Não foi possível obter resposta agora (${detail}). Tente novamente.`);
      }
    }
  } finally {
    rl.close();
  }
}

void runCli();
