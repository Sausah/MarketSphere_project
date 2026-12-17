import type { HealthCheckResponse } from '@marketsphere/shared';
import { NextResponse } from 'next/server';

export async function GET(): Promise<NextResponse<HealthCheckResponse>> {
  return NextResponse.json(
    {
      status: 'ok',
      service: 'marketsphere-web',
      version: '0.1.0',
      environment: process.env.NODE_ENV ?? 'development',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Number(process.uptime().toFixed(3)),
    },
    { status: 200 },
  );
}
