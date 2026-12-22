// La forma delle richieste e delle risposte di Vercel. Solo tipi: così non serve il pacchetto @vercel/node, che si porta dietro
// decine di librerie (alcune con difetti di sicurezza noti) per due nomi.
import type { IncomingMessage, ServerResponse } from "node:http";

export interface VercelRequest extends IncomingMessage { query: Partial<Record<string, string | string[]>>; body: any }
export interface VercelResponse extends ServerResponse { status(code: number): VercelResponse; json(body: unknown): VercelResponse; send(body: unknown): VercelResponse }
