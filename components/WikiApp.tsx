'use client';

import React, { useState, useRef, useCallback } from 'react';
import { WikiProvider } from '@/contexts/WikiContext';
import { NotificationProvider } from '@/contexts/NotificationContext';
import NotificationContainer from '@/components/NotificationContainer';
import WikiSidebar from '@/components/WikiSidebar';
import WikiEditor from '@/components/WikiEditor';
import WikiModals from '@/components/WikiModals';
import { WikiAppProps } from '@/types/components';

const WikiApp: React.FC<WikiAppProps> = ({ className = '' }) => {
  // 레이아웃 상태
  const [sidebarWidth, setSidebarWidth] = useState(320);
  const [isResizing, setIsResizing] = useState(false);
  
  // 리사이즈 관련 ref
  const resizerRef = useRef<HTMLDivElement>(null);

  // 사이드바 리사이즈 핸들러
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);

    const handleMouseMove = (e: MouseEvent) => {
      const newWidth = e.clientX;
      if (newWidth >= 200 && newWidth <= 600) {
        setSidebarWidth(newWidth);
      }
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  }, []);

  return (
    <NotificationProvider>
      <WikiProvider>
        <div className={`flex h-screen bg-gray-50 ${className}`}>
          {/* 사이드바 */}
          <div
            style={{ width: sidebarWidth }}
            className="flex-shrink-0 bg-white border-r border-gray-200"
          >
            <WikiSidebar width={sidebarWidth} className="h-full" />
          </div>

          {/* 리사이저 */}
          <div
            ref={resizerRef}
            className={`w-1 bg-gray-200 cursor-col-resize hover:bg-gray-300 transition-colors ${
              isResizing ? 'bg-blue-400' : ''
            }`}
            onMouseDown={handleMouseDown}
          />

          {/* 메인 에디터 영역 */}
          <div className="flex-1 flex flex-col min-w-0">
            <WikiEditor className="flex-1" />
          </div>

          {/* 모달 컨테이너 */}
          <WikiModals />
        </div>

        {/* 알림 컨테이너 */}
        <NotificationContainer />
      </WikiProvider>
    </NotificationProvider>
  );
};

export default WikiApp;