import { loadEnvConfig } from '@next/env';
import { readFileSync } from 'node:fs';
loadEnvConfig(process.cwd());
const {db}=await import('../lib/server/db');
await db().unsafe(readFileSync('db/schema.sql','utf8'));await db().end();console.log('Database schema ready');
