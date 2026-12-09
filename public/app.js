const INITIAL_GREETING =
  'Olá! Sou o Lino, atendente virtual da MuryBeauty. Posso listar nossos produtos, mostrar detalhes, consultar seus pedidos ou criar um pedido novo para você. Como posso ajudar?';

const messagesEl = document.getElementById('messages');
const formEl = document.getElementById('chat-form');
const inputEl = document.getElementById('message-input');
const sendBtn = document.getElementById('send-btn');
const newChatBtn = document.getElementById('new-chat-btn');

// Mantido em memória da aba para garantir independência entre abas (RF-UI-02.2).
let conversationId = crypto.randomUUID();
let inFlight = false;

function scrollToBottom() {
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function appendMessage(role, text, options = {}) {
  const row = document.createElement('div');
  row.className = `msg-row ${role}`;
  if (options.thinking) row.classList.add('thinking');
  if (options.error) row.classList.add('error');

  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  bubble.textContent = text;
  row.appendChild(bubble);

  if (options.toolsText) {
    const meta = document.createElement('div');
    meta.className = 'tools-meta';
    meta.textContent = `Ferramentas: ${options.toolsText}`;
    row.appendChild(meta);
  }

  messagesEl.appendChild(row);
  scrollToBottom();
  return row;
}

function setBusy(busy) {
  inFlight = busy;
  inputEl.disabled = busy;
  sendBtn.disabled = busy;
  newChatBtn.disabled = busy;
}

function renderInitialState() {
  messagesEl.replaceChildren();
  appendMessage('bot', INITIAL_GREETING);
  inputEl.focus();
}

formEl.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (inFlight) return;

  const message = inputEl.value.trim();
  if (!message) return;

  appendMessage('user', message);
  inputEl.value = '';
  setBusy(true);
  const thinkingRow = appendMessage('bot', 'Lino está pensando…', { thinking: true });

  try {
    const response = await fetch('/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationId, message }),
    });

    const data = await response.json().catch(() => ({}));
    thinkingRow.remove();

    if (!response.ok) {
      appendMessage('bot', data.error || 'Não foi possível falar com o Lino agora. Tente novamente.', {
        error: true,
      });
      return;
    }

    const tools = Array.isArray(data.toolsCalled) ? data.toolsCalled : [];
    const toolsText = tools.length > 0 ? tools.map((t) => t.display).join(', ') : 'nenhuma';
    appendMessage('bot', data.reply || '', { toolsText });
  } catch {
    thinkingRow.remove();
    appendMessage('bot', 'Não foi possível conectar ao servidor do chat. Tente novamente.', {
      error: true,
    });
  } finally {
    setBusy(false);
    inputEl.focus();
  }
});

newChatBtn.addEventListener('click', async () => {
  if (inFlight) return;

  const previousId = conversationId;
  conversationId = crypto.randomUUID();
  renderInitialState();

  try {
    await fetch('/chat/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationId: previousId }),
    });
  } catch {
    // Mesmo sem resposta do reset, a aba já assumiu um novo conversationId.
  }
});

renderInitialState();
