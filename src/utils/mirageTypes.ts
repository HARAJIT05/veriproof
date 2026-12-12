export interface MirageObject {
  name: string;
  score: number | null;
  position: string | null;
}

export interface MirageAnalysis {
  description: string | null;
  scene: Record<string, string>;
  objects: MirageObject[];
  text: string[];
  captureType: string | null;
  captureConfidence: number | null;
  model: string;
}

export async function analyzeImageWithMirage(file: File): Promise<MirageAnalysis> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch('/api/analyze', {
    method: 'POST',
    body: formData,
  });

  const payload = await response.json();
  if (!response.ok || !payload.success || !payload.analysis) {
    throw new Error(payload.error || 'Local Mirage analysis unavailable');
  }

  return payload.analysis as MirageAnalysis;
}
