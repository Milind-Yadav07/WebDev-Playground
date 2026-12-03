import React from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { python } from '@codemirror/lang-python';
import { cpp } from '@codemirror/lang-cpp';
import { java } from '@codemirror/lang-java';
import { oneDark } from '@codemirror/theme-one-dark';
import { useTheme } from '../context/ThemeContext';

const CodeEditor = ({ language, value, onChange, readOnly = false }) => {
    const { theme } = useTheme();
    const getExtensions = () => {
        switch (language) {
            case 'python': return [python()];
            case 'c':
            case 'cpp': return [cpp()];
            case 'java': return [java()];
            case 'javascript': return [javascript({ jsx: true })];
            case 'html': return [html()];
            case 'css': return [css()];
            default: return [];
        }
    };

    return (
        <div className="h-full w-full flex flex-col bg-[#1e1e2e]">
            <div className="flex-1 overflow-auto">
                <CodeMirror
                    value={value}
                    height="100%"
                    extensions={getExtensions()}
                    theme={theme === 'light' ? 'light' : oneDark}
                    onChange={onChange}
                    readOnly={readOnly}
                    editable={!readOnly}
                    style={{ fontSize: '14px', height: '100%' }}

                    basicSetup={{
                        lineNumbers: true,
                        foldGutter: true,
                        highlightActiveLineGutter: true,
                        highlightActiveLine: true,
                        bracketMatching: true,
                        closeBrackets: true,
                        autocompletion: true,
                        tabSize: 4,
                    }}
                />
            </div>
        </div>
    );
};

export default CodeEditor;
