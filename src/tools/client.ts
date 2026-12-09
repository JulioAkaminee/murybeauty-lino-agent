import { getApiBaseUrl } from '../config.js';

export interface StoreHttpResult {
  ok: boolean;
  status: number;
  data?: unknown;
  errorText?: string;
}

export interface StoreClientOptions {
  baseUrl?: string;
  timeoutMs?: number;
}

/** Faz requisição HTTP à API da loja com timeout, convertendo falhas de rede em dado de erro (RF-AGT-09). */
export async function requestStoreApi(
  path: string,
  init: RequestInit = {},
  options: StoreClientOptions = {},
): Promise<StoreHttpResult> {
  const baseUrl = (options.baseUrl ?? getApiBaseUrl()).replace(/\/+$/, '');
  const timeoutMs = options.timeoutMs ?? 5000;

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      ...init,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    return {
      ok: false,
      status: 0,
      errorText: 'Não foi possível conectar ao sistema da loja no momento (serviço indisponível).',
    };
  }

  const rawText = await response.text();
  let parsed: unknown;
  if (rawText.length > 0) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = rawText;
    }
  }

  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      data: parsed,
      errorText: parsed !== undefined ? JSON.stringify(parsed) : `Erro HTTP ${response.status} na loja.`,
    };
  }

  return {
    ok: true,
    status: response.status,
    data: parsed,
  };
}
