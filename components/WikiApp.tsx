'use client';

import React, { useEffect } from 'react';
import { WikiProvider, useWikiContext } from '@/contexts/WikiContext';
import { TreeDataProvider, useTreeDataContext } from '@/contexts/TreeDataContext';
import { NotificationProvider } from '@/contexts/NotificationContext';
import NotificationContainer from '@/components/NotificationContainer';
import WikiSidebar from '@/components/WikiSidebar';
import WikiEditor from '@/components/WikiEditor';
import WikiModals from '@/components/WikiModals';
import { WikiAppProps } from '@/types/components';
import { useResize } from '@/hooks/useResize';
import { FileNode } from '@/types';

// README.md 파일 찾기 헬퍼 함수
const findReadmeFile = (nodes: FileNode[]): string | null => {
  for (const node of nodes) {
    if (node.type === 'file') {
      const fileName = node.name.toLowerCase();
      if (fileName === 'readme.md' || fileName === 'readme.txt') {
        return node.path;
      }
    }
    if (node.children) {
      const found = findReadmeFile(node.children);
      if (found) return found;
    }
  }
  return null;
};

// TreeDataContext를 사용하는 내부 컴포넌트
const WikiAppWithTreeData: React.FC<{
  sidebarWidth: number;
  isResizing: boolean;
  resizerProps: React.HTMLAttributes<HTMLDivElement>;
}> = ({ sidebarWidth, isResizing, resizerProps }) => {
  const { selectFile } = useTreeDataContext();
  const { files, loadFile } = useWikiContext();

  // 초기 README.md 자동 로드
  useEffect(() => {
    const loadInitialFile = async () => {
      if (files.length > 0) {
        const readmePath = findReadmeFile(files);
        if (readmePath) {
          selectFile(readmePath);
          await loadFile(readmePath);
        }
      }
    };

    loadInitialFile();
  }, [files, selectFile, loadFile]);

  return (
    <div className="flex h-screen bg-gray-50">
      {/* 사이드바 */}
      <div
        style={{ width: sidebarWidth }}
        className="flex-shrink-0 bg-white border-r border-gray-200"
      >
        <WikiSidebar width={sidebarWidth} className="h-full" />
      </div>

      {/* 리사이저 */}
      <div
        className={`w-1 bg-gray-200 cursor-col-resize hover:bg-gray-300 transition-colors ${
          isResizing ? 'bg-blue-400' : ''
        }`}
        {...resizerProps}
      />

      {/* 메인 에디터 영역 */}
      <div className="flex-1 flex flex-col min-w-0">
        <WikiEditor className="flex-1" />
      </div>

      {/* 모달 컨테이너 */}
      <WikiModals />

      {/* 알림 컨테이너 */}
      <NotificationContainer />
    </div>
  );
};

// TreeDataProvider를 사용하기 위한 내부 컴포넌트
const WikiAppContent: React.FC<{
  sidebarWidth: number;
  isResizing: boolean;
  resizerProps: React.HTMLAttributes<HTMLDivElement>;
}> = ({ sidebarWidth, isResizing, resizerProps }) => {
  const { files } = useWikiContext();

  return (
    <TreeDataProvider files={files}>
      <WikiAppWithTreeData
        sidebarWidth={sidebarWidth}
        isResizing={isResizing}
        resizerProps={resizerProps}
      />
    </TreeDataProvider>
  );
};

const WikiApp: React.FC<WikiAppProps> = () => {
  // 사이드바 리사이즈 훅 (초기 너비 320)
  const { size: sidebarWidth, isResizing, resizerProps } = useResize({
    initial: 320,
    min: 200,
    max: 600
  });

  return (
    <NotificationProvider>
      <WikiProvider>
        <WikiAppContent
          sidebarWidth={sidebarWidth}
          isResizing={isResizing}
          resizerProps={resizerProps}
        />
      </WikiProvider>
    </NotificationProvider>
  );
};

export default WikiApp;