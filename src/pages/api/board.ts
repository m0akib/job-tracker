import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { respond } from '../../lib/api';
import { readBoard } from '../../lib/store';

export const GET: APIRoute = () => respond(() => readBoard(env.BUCKET));
