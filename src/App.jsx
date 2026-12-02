import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Navbar from './components/Navbar';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';
import { EditorProvider } from './context/EditorContext';
import { ToastProvider } from './context/ToastContext';
import { RoomProvider } from './context/RoomContext';

const EditorPage = () => (
  <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#181824] text-white">
    <Navbar />
    <Layout />
  </div>
);

function App() {
  return (
    <BrowserRouter>
      <EditorProvider>
        <ToastProvider>
          <RoomProvider>
            <Routes>
              <Route path="/" element={<EditorPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/signup" element={<SignupPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </RoomProvider>
        </ToastProvider>
      </EditorProvider>
    </BrowserRouter>
  );
}

export default App;
