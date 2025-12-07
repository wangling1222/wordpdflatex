import React, { useState, useCallback } from 'react';
import { Upload, FileType, FileText, Download, RefreshCw, Code, Loader2 } from 'lucide-react';
import { Header } from './components/Header';
import { Button } from './components/Button';
import { Logs } from './components/Logs';
import { AppStatus, ProcessingLog, ConversionResult, ExtractedImage } from './types';
import { readFileAsBase64, extractImagesFromDocx, extractDocxRawXml, generateZipPackage } from './utils/docUtils';
import { convertDocToLatex } from './services/geminiService';

// Helper for download
const downloadBlob = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
};

export default function App() {
  const [status, setStatus] = useState<AppStatus>(AppStatus.IDLE);
  const [logs, setLogs] = useState<ProcessingLog[]>([]);
  const [result, setResult] = useState<ConversionResult | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const addLog = useCallback((message: string, type: 'info' | 'success' | 'error' = 'info') => {
    setLogs(prev => [...prev, { timestamp: Date.now(), message, type }]);
  }, []);

  const handleFile = async (file: File) => {
    if (!file) return;
    
    // Validate type
    const isDocx = file.name.endsWith('.docx');
    const isPdf = file.type === 'application/pdf';

    if (!isDocx && !isPdf) {
      addLog("Unsupported file format. Please upload .docx or .pdf", "error");
      return;
    }

    setStatus(AppStatus.READING_FILE);
    setLogs([]); // Clear previous logs
    setResult(null);
    addLog(`Started processing: ${file.name}`, 'info');

    try {
      let extractedImages: ExtractedImage[] = [];
      let inputDataForAI = "";

      if (isDocx) {
        // --- DOCX PROCESSING ---
        // 1. Extract Images
        setStatus(AppStatus.EXTRACTING_ASSETS);
        addLog("Extracting images from DOCX container...", "info");
        extractedImages = await extractImagesFromDocx(file);
        addLog(`Extracted ${extractedImages.length} images.`, "success");

        // 2. Extract Text/Structure (XML)
        setStatus(AppStatus.READING_FILE);
        addLog("Extracting document structure (XML)...", "info");
        inputDataForAI = await extractDocxRawXml(file);
        addLog("Document structure parsed.", "success");

      } else {
        // --- PDF PROCESSING ---
        addLog("PDF detected. Using visual structure analysis.", "info");
        
        setStatus(AppStatus.READING_FILE);
        inputDataForAI = await readFileAsBase64(file);
      }
      
      // 3. AI Conversion
      setStatus(AppStatus.PROCESSING_AI);
      addLog("Sending data to Gemini 3 Pro for conversion...", "info");
      
      const latexCode = await convertDocToLatex(
        inputDataForAI,
        isDocx ? 'docx' : 'pdf',
        (msg) => addLog(msg, 'info')
      );
      
      addLog("LaTeX code generated successfully.", "success");

      setResult({
        fileName: file.name,
        latexCode,
        images: extractedImages
      });
      setStatus(AppStatus.COMPLETED);

    } catch (error: any) {
      setStatus(AppStatus.ERROR);
      addLog(error.message || "An unexpected error occurred.", "error");
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const handleDownload = async () => {
    if (!result) return;
    
    setStatus(AppStatus.GENERATING_ZIP);
    addLog("Bundling files into ZIP archive...", "info");
    
    try {
      const blob = await generateZipPackage(result.latexCode, result.images);
      const zipName = result.fileName.replace(/\.[^/.]+$/, "") + "_latex.zip";
      downloadBlob(blob, zipName);
      addLog("Download started!", "success");
      setStatus(AppStatus.COMPLETED);
    } catch (e) {
      addLog("Failed to generate ZIP file", "error");
      setStatus(AppStatus.COMPLETED);
    }
  };

  return (
    <div className="min-h-screen flex flex-col font-sans">
      <Header />
      
      <main className="flex-1 max-w-5xl mx-auto w-full p-4 md:p-8 space-y-8">
        
        {/* Intro Section */}
        <section className="text-center space-y-4 py-8">
          <h1 className="text-4xl md:text-5xl font-extrabold text-slate-900 tracking-tight">
            Document to <span className="text-accent">LaTeX</span>
          </h1>
          <p className="text-slate-600 max-w-2xl mx-auto text-lg">
            Convert complex Word and PDF documents into compilation-ready LaTeX. 
            Preserves math formulas, tables, and document structure using generic AI vision.
          </p>
        </section>

        {/* Upload Area */}
        <section 
          className={`
            relative border-2 border-dashed rounded-2xl p-10 transition-all duration-300 text-center
            ${dragActive ? 'border-accent bg-blue-50/50 scale-[1.01]' : 'border-slate-300 bg-white hover:border-slate-400'}
            ${status !== AppStatus.IDLE && status !== AppStatus.COMPLETED && status !== AppStatus.ERROR ? 'opacity-50 pointer-events-none' : ''}
          `}
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
        >
          <input 
            type="file" 
            id="file-upload" 
            className="hidden" 
            accept=".docx,.pdf"
            onChange={(e) => e.target.files && handleFile(e.target.files[0])}
          />
          
          <div className="flex flex-col items-center space-y-4">
            <div className={`p-4 rounded-full ${dragActive ? 'bg-blue-100' : 'bg-slate-100'}`}>
              <Upload className={`w-8 h-8 ${dragActive ? 'text-accent' : 'text-slate-400'}`} />
            </div>
            <div>
              <p className="text-lg font-semibold text-slate-700">
                Click to upload or drag and drop
              </p>
              <p className="text-sm text-slate-500 mt-1">
                Supports .docx (Word) and .pdf (PDF)
              </p>
            </div>
            <Button 
              onClick={() => document.getElementById('file-upload')?.click()}
              variant="outline"
            >
              Select File
            </Button>
          </div>
        </section>

        {/* Processing Status & Logs */}
        {(status !== AppStatus.IDLE || logs.length > 0) && (
           <section className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
             <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-slate-800">Processing Status</h2>
                {status === AppStatus.PROCESSING_AI && (
                   <div className="flex items-center space-x-2 text-accent text-sm">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Analyzing document structure...</span>
                   </div>
                )}
             </div>
             <Logs logs={logs} />
           </section>
        )}

        {/* Results Preview */}
        {status === AppStatus.COMPLETED && result && (
          <section className="grid grid-cols-1 md:grid-cols-3 gap-6 animate-in fade-in slide-in-from-bottom-8 duration-700">
            {/* Stats Card */}
            <div className="md:col-span-1 bg-white rounded-xl p-6 shadow-sm border border-slate-200 space-y-4 h-fit">
              <h3 className="font-semibold text-slate-900 flex items-center">
                <FileType className="w-5 h-5 mr-2 text-accent" />
                Conversion Summary
              </h3>
              <div className="space-y-3 text-sm text-slate-600">
                <div className="flex justify-between border-b border-slate-100 pb-2">
                  <span>Input File</span>
                  <span className="font-mono text-slate-800 truncate max-w-[150px]">{result.fileName}</span>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-2">
                  <span>Images Extracted</span>
                  <span className="font-medium text-slate-800">{result.images.length}</span>
                </div>
                 <div className="flex justify-between border-b border-slate-100 pb-2">
                  <span>LaTeX Size</span>
                  <span className="font-medium text-slate-800">{(result.latexCode.length / 1024).toFixed(2)} KB</span>
                </div>
              </div>
              
              <Button 
                onClick={handleDownload} 
                className="w-full mt-4" 
                icon={<Download className="w-4 h-4" />}
              >
                Download Project (.zip)
              </Button>
              
              <Button 
                onClick={() => {
                  setStatus(AppStatus.IDLE);
                  setLogs([]);
                  setResult(null);
                }} 
                variant="secondary" 
                className="w-full"
                icon={<RefreshCw className="w-4 h-4" />}
              >
                Convert Another
              </Button>
            </div>

            {/* Code Preview */}
            <div className="md:col-span-2 bg-white rounded-xl shadow-sm border border-slate-200 flex flex-col overflow-hidden h-[500px]">
              <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Code className="w-5 h-5 text-slate-500" />
                  <span className="font-medium text-slate-700">main.tex Preview</span>
                </div>
                <span className="text-xs text-slate-400 bg-slate-200/50 px-2 py-1 rounded">Read-only</span>
              </div>
              <div className="flex-1 bg-slate-50 overflow-auto p-4">
                 <pre className="font-mono text-xs sm:text-sm text-slate-800 whitespace-pre-wrap break-all leading-relaxed">
                   {result.latexCode}
                 </pre>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
