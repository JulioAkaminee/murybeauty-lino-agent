import dotenv from 'dotenv';

dotenv.config({ quiet: true });

export type EffortLevel = 'low' | 'medium' | 'high' | 'xhigh' | 'max';

const VALID_EFFORTS: ReadonlySet<string> = new Set<EffortLevel>([
  'low',
  'medium',
  'high',
  'xhigh',
  'max',
]);

function parsePort(raw: string | undefined, fallback: number, envName: string): number {
  if (!raw || raw.trim() === '') return fallback;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    throw new Error(`Variável ${envName} inválida ("${raw}"). Use uma porta entre 1 e 65535.`);
  }
  return parsed;
}

/** Porta HTTP da API simulada da loja (D-21). */
export function getApiPort(): number {
  return parsePort(process.env.API_PORT, 3001, 'API_PORT');
}

/** Porta HTTP da interface web do Lino (D-21). */
export function getWebPort(): number {
  return parsePort(process.env.WEB_PORT, 3000, 'WEB_PORT');
}

/** URL base da API da loja consumida pelas ferramentas HTTP. */
export function getApiBaseUrl(): string {
  const raw = process.env.API_BASE_URL?.trim();
  const base = raw && raw.length > 0 ? raw : 'http://localhost:3001';
  return base.replace(/\/+$/, '');
}

export interface AgentConfig {
  apiKey: string;
  model: string;
  effort: EffortLevel;
}

/** Lê e valida as configurações da Anthropic no `.env` (RNF-03, RF-AGT-10, D-26). */
export function getAgentConfig(): AgentConfig {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim() ?? '';
  if (!apiKey) {
    throw new Error(
      'ANTHROPIC_API_KEY não configurada. Copie .env.example para .env e preencha sua chave da Anthropic.',
    );
  }

  const model = process.env.ANTHROPIC_MODEL?.trim() || 'claude-sonnet-5-5';
  const rawEffort = process.env.ANTHROPIC_EFFORT?.trim() || 'low';
  if (!VALID_EFFORTS.has(rawEffort)) {
    throw new Error(
      `ANTHROPIC_EFFORT inválido ("${rawEffort}"). Use: low, medium, high, xhigh ou max.`,
    );
  }

  return {
    apiKey,
    model,
    effort: rawEffort as EffortLevel,
  };
}
