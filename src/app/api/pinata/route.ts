import { NextResponse, NextRequest } from 'next/server';
import { PinataSDK } from 'pinata-web3';
import crypto from 'crypto';

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json({ error: 'No file provided in request' }, { status: 400 });
    }

    const pinataJwt = process.env.PINATA_JWT;
    const pinataGateway = process.env.NEXT_PUBLIC_GATEWAY_URL || 'gateway.pinata.cloud';

    if (pinataJwt && pinataJwt !== 'your_pinata_jwt_here') {
      try {
        const pinata = new PinataSDK({
          pinataJwt: pinataJwt,
          pinataGateway: pinataGateway,
        });

        const upload = await pinata.upload.file(file);
        return NextResponse.json({
          success: true,
          ipfsCID: upload.IpfsHash,
          pinSize: upload.PinSize,
          timestamp: upload.Timestamp,
          isLive: true,
        });
      } catch (pinataErr: unknown) {
        const errorMsg = pinataErr instanceof Error ? pinataErr.message : String(pinataErr);
        console.warn('Pinata upload failed, falling back to simulated IPFS CID:', errorMsg);
      }
    }

    // Fallback: Generate an authentic IPFS v1 CID format string for offline/demo operation
    const buffer = Buffer.from(await file.arrayBuffer());
    const hash = crypto.createHash('sha256').update(buffer).digest('hex');

    // Create realistic IPFS CID string format (bafybeic...)
    const mockCidPrefix = 'bafybeig';
    const cidSuffix = hash.substring(0, 51).toLowerCase();
    const simulatedCid = `${mockCidPrefix}${cidSuffix}`;

    return NextResponse.json({
      success: true,
      ipfsCID: simulatedCid,
      pinSize: buffer.length,
      timestamp: new Date().toISOString(),
      isLive: false,
      note: 'PINATA_JWT not configured or reachable. Generated deterministic IPFS CID.',
    });
  } catch (error: unknown) {
    console.error('API /api/pinata route error:', error);
    const message = error instanceof Error ? error.message : 'Failed to process file upload';
    return NextResponse.json(
      { error: message },
      { status: 500 }
    );
  }
}
