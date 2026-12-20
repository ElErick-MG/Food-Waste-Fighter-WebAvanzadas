import { Injectable } from '@nestjs/common';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

export interface ResetMailPayload {
  email: string;
  link: string;
}

@Injectable()
export class ResetMailService {
  // Local simulation only. Directory uses 0700 and files 0600, never served over HTTP.
  async deliver({ email, link }: ResetMailPayload): Promise<void> {
    const outboxDir = resolve(process.env.OUTBOX_DIR || resolve(process.cwd(), 'work/outbox'));
    await mkdir(outboxDir, { recursive: true, mode: 0o700 });
    const filePath = resolve(outboxDir, `${randomUUID()}.json`);
    await writeFile(
      filePath,
      JSON.stringify({ to: email, link, createdAt: new Date().toISOString() }, null, 2),
      { mode: 0o600, flag: 'wx' },
    );
  }
}
