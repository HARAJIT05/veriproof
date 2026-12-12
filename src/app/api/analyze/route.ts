import { NextRequest, NextResponse } from 'next/server';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { writeFile, unlink } from 'fs/promises';
import path from 'path';
import os from 'os';
import crypto from 'crypto';

export const runtime = 'nodejs';

const execFileAsync = promisify(execFile);

export async function POST(request: NextRequest) {
  let tempFilePath: string | null = null;

  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json(
        { success: false, error: 'No image file provided' },
        { status: 400 }
      );
    }

    const ext = path.extname(file.name) || '.img';
    const tempName = `veriproof-mirage-${crypto.randomUUID()}${ext}`;
    tempFilePath = path.join(os.tmpdir(), tempName);

    const buffer = Buffer.from(await file.arrayBuffer());
    await writeFile(tempFilePath, buffer);

    const scriptPath = path.join(process.cwd(), 'scripts', 'analyze_image.py');
    const pythonBin = process.env.PYTHON_BIN || 'python3';
    const mirageModelDir = process.env.MIRAGE_MODEL_DIR || path.join(process.cwd(), 'model_mirage');

    const { stdout } = await execFileAsync(pythonBin, [scriptPath, tempFilePath], {
      timeout: 30000,
      maxBuffer: 4 * 1024 * 1024,
      env: {
        ...process.env,
        MIRAGE_MODEL_DIR: mirageModelDir,
      },
    });

    const analysis = JSON.parse(stdout.trim());

    return NextResponse.json({
      success: true,
      analysis,
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Failed to run Mirage visual analysis';
    console.warn('API /api/analyze error:', message);

    return NextResponse.json(
      {
        success: false,
        error: 'Local Mirage analysis failed. Ensure Pillow is installed and model_mirage assets are present.',
      },
      { status: 500 }
    );
  } finally {
    if (tempFilePath) {
      await unlink(tempFilePath).catch(() => {});
    }
  }
}
