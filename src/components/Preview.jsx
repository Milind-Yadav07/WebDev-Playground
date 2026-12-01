import React, { useEffect, useMemo, useState } from 'react';
import { FaExpand, FaCompress, FaTerminal } from 'react-icons/fa';
import { useEditor } from '../context/EditorContext';

const Preview = () => {
    const {
        activeLanguage,
        webPreviewSnapshot,
        stdin,
        setStdin,
        isRunning,
        compileResult,
        lastRunBy,
        clearOutput
    } = useEditor();


    const [isFullscreen, setIsFullscreen] = useState(false);
    const [webLogs, setWebLogs] = useState([]);
    const [showWebConsole, setShowWebConsole] = useState(false);

    useEffect(() => {
        const handleMessage = (event) => {
            const data = event.data;
            if (!data || data.source !== 'webdev-playground-preview') return;

            if (data.type === 'clear') {
                setWebLogs([]);
                return;
            }

            setWebLogs((prev) => [
                ...prev.slice(-99),
                {
                    id: Date.now() + Math.random(),
                    level: data.level || 'log',
                    text: data.text || ''
                }
            ]);
        };

        window.addEventListener('message', handleMessage);
        return () => window.removeEventListener('message', handleMessage);
    }, []);

    const srcDoc = useMemo(() => {
        const consoleBridge = `
          <script>
            (function() {
              try {
                window.parent.postMessage({ source: 'webdev-playground-preview', type: 'clear' }, '*');
              } catch {}
              const formatArg = (arg) => {
                if (arg instanceof Error) return arg.stack || arg.message;
                if (typeof arg === 'object' && arg !== null) {
                  try { return JSON.stringify(arg, null, 2); } catch { return String(arg); }
                }
                return String(arg);
              };
              const send = (level, args) => {
                try {
                  window.parent.postMessage({
                    source: 'webdev-playground-preview',
                    level,
                    text: Array.from(args).map(formatArg).join(' ')
                  }, '*');
                } catch {}
              };
              ['log', 'info', 'warn', 'error'].forEach((level) => {
                const orig = console[level];
                console[level] = function() {
                  send(level, arguments);
                  if (orig) orig.apply(console, arguments);
                };
              });
              window.addEventListener('error', function(e) {
                send('error', [e.message + (e.lineno ? ' (line ' + e.lineno + ')' : '')]);
              });
            })();
          </script>
        `;

        return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style>${webPreviewSnapshot.css}</style>
    ${consoleBridge}
  </head>
  <body>
    ${webPreviewSnapshot.html}
    <script>
      try {
        ${webPreviewSnapshot.js}
      } catch (err) {
        console.error(err && err.message ? err.message : String(err));
      }
    </script>
  </body>
</html>`;
    }, [webPreviewSnapshot]);

    const hasOutput =
        compileResult.stdout !== '' ||
        compileResult.stderr !== '' ||
        compileResult.exitCode !== null;

    return (
        <div
            className={`flex flex-col bg-[#1e1e2e] ${
                isFullscreen ? 'fixed inset-0 z-[1500] h-screen w-screen' : 'relative h-full w-full'
            }`}
        >
            {/* Output Panel Header */}
            <div className="h-11 bg-[#181824] border-b border-[#34344a] flex items-center justify-between px-3.5 shrink-0">
                <div className="flex items-center gap-2.5 text-sm font-semibold text-white">
                    <span>Output</span>
                    {activeLanguage !== 'web' && compileResult.executionTimeMs !== null && (
                        <span className="text-[11px] font-medium text-[#e2b0ff] bg-[#A100FF]/20 border border-[#A100FF]/40 px-2 py-0.5 rounded">
                            {compileResult.executionTimeMs} ms
                        </span>
                    )}
                    {lastRunBy && (
                        <span className="text-[11px] font-medium text-[#b4b4c7] bg-[#262638] border border-[#34344a] px-2 py-0.5 rounded">
                            Run by {lastRunBy}
                        </span>
                    )}
                </div>


                <div className="flex items-center gap-2">
                    {activeLanguage === 'web' ? (
                        <button
                            onClick={() => setShowWebConsole((prev) => !prev)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium border transition cursor-pointer ${
                                showWebConsole
                                    ? 'border-[#A100FF] text-[#e2b0ff] bg-[#A100FF]/20'
                                    : 'border-[#34344a] bg-[#262638] text-[#b4b4c7] hover:border-[#A100FF] hover:text-white'
                            }`}
                            title="Toggle JS Console"
                        >
                            <FaTerminal size={11} /> Console ({webLogs.length})
                        </button>
                    ) : (
                        <button
                            onClick={clearOutput}
                            className="px-3 py-1 rounded text-xs font-medium border border-[#34344a] bg-[#262638] text-[#b4b4c7] hover:border-[#A100FF] hover:text-white transition cursor-pointer"
                            title="Clear Output"
                        >
                            Clear
                        </button>
                    )}

                    <button
                        onClick={() => setIsFullscreen((prev) => !prev)}
                        className="w-8 h-8 rounded border border-[#34344a] bg-[#262638] text-[#b4b4c7] hover:border-[#A100FF] hover:text-white flex items-center justify-center transition cursor-pointer"
                        title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
                    >
                        {isFullscreen ? <FaCompress size={12} /> : <FaExpand size={12} />}
                    </button>
                </div>
            </div>

            {/* Body: Programming Language Terminal OR Web Output Iframe */}
            {activeLanguage !== 'web' ? (
                <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
                    <div className="flex-1 p-4 overflow-y-auto font-mono text-sm leading-relaxed text-white">
                        {isRunning ? (
                            <div className="text-[#e2b0ff] font-medium">
                                Compiling and running code...
                            </div>
                        ) : !hasOutput ? (
                            <div className="font-sans text-sm text-[#9e9eb3]">
                                Click <strong className="text-[#e2b0ff]">Run</strong> to execute your{' '}
                                {activeLanguage.toUpperCase()} program and see the output here.
                            </div>
                        ) : (
                            <>
                                {compileResult.stdout && (
                                    <pre className="m-0 whitespace-pre-wrap break-words font-mono text-white">
                                        {compileResult.stdout}
                                    </pre>
                                )}
                                {compileResult.stderr && (
                                    <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-red-400">
                                        {compileResult.stderr}
                                    </pre>
                                )}
                                <div
                                    className={`mt-5 text-xs ${
                                        compileResult.exitCode === 0
                                            ? 'text-[#b4b4c7]'
                                            : 'text-red-400'
                                    }`}
                                >
                                    {compileResult.exitCode === 0
                                        ? '=== Code Execution Successful ==='
                                        : '=== Exited with Errors ==='}
                                </div>
                            </>
                        )}
                    </div>

                    {/* Custom Input (stdin) Box at Bottom */}
                    <div className="border-t border-[#34344a] bg-[#181824] flex flex-col shrink-0">
                        <div className="px-4 py-1.5 text-xs font-semibold text-[#b4b4c7] border-b border-[#34344a]">
                            Custom Input (stdin)
                        </div>
                        <textarea
                            className="w-full border-0 bg-[#222233] text-white px-4 py-2.5 font-mono text-xs resize-none outline-none placeholder:text-[#8e8ea6]"
                            value={stdin}
                            onChange={(e) => setStdin(e.target.value)}
                            placeholder="Enter input values here (if your program uses input / scanf / cin / Scanner)..."
                            rows={3}
                        />
                    </div>
                </div>
            ) : (
                <div className="flex-1 flex flex-col min-h-0">
                    <iframe
                        key={webPreviewSnapshot.runId}
                        title="preview"
                        srcDoc={srcDoc}
                        sandbox="allow-scripts allow-modals"
                        className="flex-1 w-full border-0 bg-white"
                    />
                    {showWebConsole && (
                        <div className="h-36 border-t border-[#34344a] bg-[#181824] flex flex-col shrink-0">
                            <div className="px-3.5 py-1.5 border-b border-[#34344a] flex justify-between items-center text-xs font-semibold text-[#b4b4c7]">
                                <span>JavaScript Console</span>
                                <button
                                    onClick={() => setWebLogs([])}
                                    className="px-2 py-0.5 rounded text-xs border border-[#34344a] bg-[#262638] text-[#b4b4c7] hover:border-[#A100FF] hover:text-white cursor-pointer"
                                >
                                    Clear
                                </button>
                            </div>
                            <div className="flex-1 px-3.5 py-2 overflow-y-auto font-mono text-xs">
                                {webLogs.length === 0 ? (
                                    <div className="text-[#8e8ea6] font-sans">
                                        No console logs yet.
                                    </div>
                                ) : (
                                    webLogs.map((log) => (
                                        <div
                                            key={log.id}
                                            className={`py-1 border-b border-[#34344a] ${
                                                log.level === 'error' ? 'text-red-400' : 'text-white'
                                            }`}
                                        >
                                            {log.text}
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default Preview;
