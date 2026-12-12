import express, { type Request, type Response } from 'express';
import { createApiApp } from '../server/apiApp.ts';

export function normalizeVercelApiUrl(rawUrl: string | undefined): string {
  const input = rawUrl || '/';
  const parsed = new URL(input, 'http://localhost');

  if (parsed.searchParams.has('__vercel_path')) {
    const subPath = (parsed.searchParams.get('__vercel_path') ?? '').replace(/^\/+/, '');
    parsed.searchParams.delete('__vercel_path');
    const qs = parsed.searchParams.toString();
    const targetPath = subPath ? `/api/${subPath}` : '/api';
    return qs ? `${targetPath}?${qs}` : targetPath;
  }

  if (!parsed.pathname.startsWith('/api')) {
    return `/api${parsed.pathname.startsWith('/') ? '' : '/'}${parsed.pathname}${parsed.search}`;
  }

  return `${parsed.pathname}${parsed.search}`;
}

let cachedApiApp: express.Express | null = null;

function getApiApp(): express.Express {
  if (!cachedApiApp) {
    cachedApiApp = createApiApp();
  }
  return cachedApiApp;
}

export function createVercelHandler() {
  const apiApp = getApiApp();
  return (req: Request, res: Response): void => {
    req.url = normalizeVercelApiUrl(req.url);
    apiApp(req, res);
  };
}

export default createVercelHandler();
