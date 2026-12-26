/**
 * Câmera, galeria e compartilhamento tiram o app da frente por ação do próprio usuário.
 * Enquanto um deles está aberto, o bloqueio dá mais tempo antes de exigir nova autenticação;
 * sem isso, uma foto que levasse mais de um minuto seria perdida.
 */
let open = 0;

export async function withExternalActivity<T>(fn: () => Promise<T>): Promise<T> {
  open += 1;
  try {
    return await fn();
  } finally {
    open -= 1;
  }
}

export const RELOCK_AFTER_MS = 60_000;
export const EXTERNAL_RELOCK_AFTER_MS = 5 * 60_000;
export const relockLimit = (): number => (open > 0 ? EXTERNAL_RELOCK_AFTER_MS : RELOCK_AFTER_MS);
