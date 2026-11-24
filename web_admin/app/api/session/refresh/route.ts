import { sessionRoute } from '@/lib/session-bff';
import type { NextRequest } from 'next/server';
export const runtime = 'nodejs';
export function POST(request: NextRequest) { return sessionRoute(request, 'refresh'); }
