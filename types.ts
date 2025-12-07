export enum AppStatus {
  IDLE = 'IDLE',
  READING_FILE = 'READING_FILE',
  EXTRACTING_ASSETS = 'EXTRACTING_ASSETS',
  PROCESSING_AI = 'PROCESSING_AI',
  GENERATING_ZIP = 'GENERATING_ZIP',
  COMPLETED = 'COMPLETED',
  ERROR = 'ERROR',
}

export interface ExtractedImage {
  name: string;
  blob: Blob;
  type: string;
}

export interface ProcessingLog {
  timestamp: number;
  message: string;
  type: 'info' | 'success' | 'error';
}

export interface ConversionResult {
  latexCode: string;
  images: ExtractedImage[];
  fileName: string;
}
