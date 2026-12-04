import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Navbar from './components/Navbar';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import OAuthCallbackPage from './pages/OAuthCallbackPage';
import SavedProgramsPage from './pages/SavedProgramsPage';
import AccountPage from './pages/AccountPage';
import { EditorProvider } from './context/EditorContext';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';

const EditorPage = () => (
  <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#181824] text-white">
    <Navbar />
    <Layout />
  </div>
);

function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <EditorProvider>
          <ToastProvider>
            <AuthProvider>
              <Routes>
                <Route path="/" element={<EditorPage />} />
                <Route path="/saved" element={<SavedProgramsPage />} />
                <Route path="/account" element={<AccountPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/signup" element={<SignupPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/oauth/callback" element={<OAuthCallbackPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </AuthProvider>
          </ToastProvider>
        </EditorProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;
