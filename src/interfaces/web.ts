import { fileURLToPath, pathToFileURL } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { resetConversation, sendMessage, type AgentReply } from '../agent/loop.js';
import { getAgentConfig, getWebPort } from '../config.js';

export interface WebAgentHandler {
  sendMessage: (conversationId: string, userMessage: string) => Promise<AgentReply>;
  resetConversation: (conversationId: string) => void;
}

const PUBLIC_DIR = fileURLToPath(new URL('../../public', import.meta.url));

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/** Cria o servidor web do Lino servindo a página estática e os endpoints de chat (RF-UI-02). */
export function createWebApp(
  agent: WebAgentHandler = { sendMessage, resetConversation },
): express.Express {
  const app = express();

  app.use(express.json());
  app.use(express.static(PUBLIC_DIR));

  app.post('/chat', async (req, res) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || !isNonEmptyString(body.conversationId) || !isNonEmptyString(body.message)) {
      res.status(400).json({ error: 'Informe "conversationId" e uma mensagem válida.' });
      return;
    }

    try {
      const result = await agent.sendMessage(body.conversationId.trim(), body.message.trim());
      res.json(result);
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      console.error(`[web] Erro ao processar /chat: ${detail}`);
      res.status(503).json({
        error: 'Não foi possível falar com o Lino agora. Verifique a conexão e tente novamente.',
      });
    }
  });

  app.post('/chat/reset', (req, res) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || !isNonEmptyString(body.conversationId)) {
      res.status(400).json({ error: 'Informe "conversationId".' });
      return;
    }

    agent.resetConversation(body.conversationId.trim());
    res.json({ ok: true });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'JSON inválido na requisição.' });
      return;
    }
    res.status(500).json({ error: 'Erro interno no servidor do chat.' });
  });

  return app;
}

const isEntrypoint =
  process.argv[1] !== undefined && pathToFileURL(process.argv[1]).href === import.meta.url;

if (isEntrypoint) {
  try {
    getAgentConfig();
  } catch (err) {
    console.error(`[erro] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }

  const port = getWebPort();
  const app = createWebApp();
  app.listen(port, () => {
    console.log(`Interface web do Lino rodando em http://localhost:${port}`);
  });
}
