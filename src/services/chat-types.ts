import type { ProviderCode } from './providers';
import type { Source, ToolResult } from './types';

export type ChatError = ProviderCode | 'MISSING_KEY' | 'MODEL_LOAD' | 'MODEL_MISSING' | 'INTERRUPTED';
export interface ChatMessage {
  id: string; role: 'user' | 'assistant'; text: string; createdAt: string;
  /** Só nas respostas. */
  status?: 'tools' | 'loading' | 'writing' | 'done' | 'stopped' | 'failed';
  error?: ChatError; thinking?: string; tools?: ToolResult[]; links?: Source[]; suggestionsHtml?: string;
  /** Quem escreveu: "gemini", "none" ou o arquivo do modelo. */
  engine?: string; model?: string; speed?: number;
  /** A resposta parou no limite de tamanho. */
  full?: boolean;
  /** Só nas perguntas: havia uma imagem anexada. */
  image?: boolean;
}
export interface Conversation { id: string; title: string; createdAt: string; updatedAt: string; promptId: string; messages: ChatMessage[] }
