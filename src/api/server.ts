import { getApiPort } from '../config.js';
import { createApiApp } from './app.js';

const port = getApiPort();
const app = createApiApp();

app.listen(port, () => {
  console.log(`API da MuryBeauty rodando em http://localhost:${port}`);
});
