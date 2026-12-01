import React, { Component } from 'react';

class ErrorBoundary extends Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false, error: null };
    }

    static getDerivedStateFromError(error) {
        return { hasError: true, error };
    }

    componentDidCatch(error, errorInfo) {
        console.error("ErrorBoundary caught an error:", error, errorInfo);
    }

    render() {
        if (this.state.hasError) {
            return (
                <div className="m-4 p-6 border border-dashed border-red-500 rounded-xl bg-red-500/5 text-red-500 text-xs text-center">
                    <h3 className="text-sm font-bold mb-1.5">Something went wrong</h3>
                    <p className="opacity-80 mb-3">This component crashed due to an unexpected error.</p>
                    <button
                        onClick={() => this.setState({ hasError: false })}
                        className="px-4 py-1.5 rounded-md bg-red-500 hover:bg-red-600 text-white text-xs font-semibold transition cursor-pointer"
                    >
                        Try Again
                    </button>
                </div>
            );
        }
        return this.props.children;
    }
}

export default ErrorBoundary;
