import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FaExpand, FaCompress, FaTerminal } from 'react-icons/fa';
import { useEditor } from '../context/EditorContext';
import { useRoom } from '../context/RoomContext';

const Preview = () => {
    const {
        activeLanguage,
        webPreviewSnapshot,
        isRunning,
        isWaitingForInput,
        compileResult,
        lastRunBy,
        clearOutput
    } = useEditor();
    const { submitTerminalInputWithSync } = useRoom();

    const iframeRef = useRef(null);
    const terminalInputRef = useRef(null);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [webLogs, setWebLogs] = useState([]);
    const [showWebConsole, setShowWebConsole] = useState(false);
    const [terminalInputByLang, setTerminalInputByLang] = useState({});
    const terminalInput = terminalInputByLang[activeLanguage] || '';

    const setTerminalInput = (val) => {
        setTerminalInputByLang((prev) => ({ ...prev, [activeLanguage]: val }));
    };

    useEffect(() => {
        if (isWaitingForInput) {
            requestAnimationFrame(() => {
                terminalInputRef.current?.focus();
            });
        }
    }, [isWaitingForInput, activeLanguage, compileResult.stdout]);

    const handleTerminalKeyDown = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            const val = terminalInput;
            setTerminalInput('');
            submitTerminalInputWithSync(val);
        }
    };

    useEffect(() => {
        const handleMessage = (event) => {
            if (iframeRef.current && event.source !== iframeRef.current.contentWindow) return;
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
        const safeCss = String(webPreviewSnapshot.css || '').replace(/<\/(style)/gi, '<\\/$1');
        const safeJs = String(webPreviewSnapshot.js || '').replace(/<\/(script)/gi, '<\\/$1');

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
                const msg = (e.error && e.error.message) || e.message || 'Uncaught script error';
                send('error', [msg]);
              });
              window.addEventListener('unhandledrejection', function(e) {
                const reason = e.reason instanceof Error ? (e.reason.message || String(e.reason)) : formatArg(e.reason);
                send('error', ['Unhandled Promise Rejection: ' + reason]);
              });
            })();
          </script>
        `;

        return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style>${safeCss}</style>
    ${consoleBridge}
  </head>
  <body>
    ${webPreviewSnapshot.html || ''}
    <script>
${safeJs}
    </script>
  </body>
</html>`;
    }, [webPreviewSnapshot]);

    const hasOutput =
        compileResult.stdout !== '' ||
        compileResult.stderr !== '' ||
        compileResult.exitCode !== null ||
        isWaitingForInput;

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
                    {activeLanguage !== 'web' && isWaitingForInput && (
                        <span className="text-[11px] font-medium text-[#e2b0ff] bg-[#A100FF]/20 border border-[#A100FF]/40 px-2 py-0.5 rounded">
                            Waiting for input — press Enter
                        </span>
                    )}
                    {activeLanguage !== 'web' && !isWaitingForInput && compileResult.executionTimeMs !== null && (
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
                            onClick={() => {
                                setTerminalInput('');
                                clearOutput();
                            }}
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

            {/* Body: Interactive Programming Language Terminal OR Web Output Iframe */}
            {activeLanguage !== 'web' ? (
                <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
                    <div
                        onClick={() => {
                            if (isWaitingForInput) terminalInputRef.current?.focus();
                        }}
                        className={`flex-1 p-4 overflow-y-auto font-mono text-sm leading-relaxed text-white ${
                            isWaitingForInput ? 'cursor-text' : ''
                        }`}
                    >
                        {isRunning && !compileResult.stdout ? (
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
                                {(compileResult.stdout !== '' || isWaitingForInput) && (
                                    <div className="m-0 whitespace-pre-wrap break-words font-mono text-white">
                                        <span>{compileResult.stdout}</span>
                                        {isWaitingForInput && (
                                            <input
                                                ref={terminalInputRef}
                                                type="text"
                                                value={terminalInput}
                                                onChange={(e) => setTerminalInput(e.target.value)}
                                                onKeyDown={handleTerminalKeyDown}
                                                size={Math.max(terminalInput.length + 1, 12)}
                                                aria-label="Program input"
                                                autoComplete="off"
                                                spellCheck={false}
                                                className="inline-block bg-[#262638]/80 border-b border-[#A100FF] outline-none text-[#e2b0ff] caret-[#A100FF] font-mono text-sm px-1 align-baseline max-w-full"
                                            />
                                        )}
                                    </div>
                                )}
                                {isRunning && compileResult.stdout && (
                                    <div className="mt-2 text-xs text-[#e2b0ff] font-medium">
                                        Running...
                                    </div>
                                )}
                                {compileResult.stderr && (
                                    <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-red-400">
                                        {compileResult.stderr}
                                    </pre>
                                )}
                                {!isWaitingForInput && !isRunning && compileResult.exitCode !== null && (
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
                                )}
                            </>
                        )}
                    </div>
                </div>
            ) : (
                <div className="flex-1 flex flex-col min-h-0">
                    <iframe
                        ref={iframeRef}
                        key={webPreviewSnapshot.runId}
                        title="preview"
                        srcDoc={srcDoc}
                        sandbox="allow-scripts allow-modals allow-forms"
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
                                            className={`py-1 border-b border-[#34344a] whitespace-pre-wrap break-words ${
                                                log.level === 'error'
                                                    ? 'text-red-400'
                                                    : log.level === 'warn'
                                                        ? 'text-amber-300'
                                                        : log.level === 'info'
                                                            ? 'text-sky-300'
                                                            : 'text-white'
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
