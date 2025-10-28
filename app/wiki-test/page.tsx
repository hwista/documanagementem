'use client';

import React from 'react';
import { WikiProvider, useWikiContext } from '@/contexts/WikiContext';
import { NotificationProvider } from '@/contexts/NotificationContext';
import NotificationContainer from '@/components/NotificationContainer';
import WikiSidebar from '@/components/WikiSidebar';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

// WikiContext를 테스트하는 내부 컴포넌트
const WikiContextTest: React.FC = () => {
  const {
    files,
    selectedFile,
    content,
    isLoading,
    loadFileTree,
    showNotification
  } = useWikiContext();

  React.useEffect(() => {
    // 컴포넌트 마운트 시 파일 트리 로드
    loadFileTree();
  }, [loadFileTree]);

  const testNotification = () => {
    showNotification('테스트 알림입니다!', 'success');
  };

  return (
    <div className="p-4">
      <h1 className="text-2xl font-bold mb-4">Wiki Context 테스트 - WikiSidebar 포함</h1>
      
      <div className="flex gap-4 h-[600px]">
        {/* WikiSidebar 테스트 */}
        <WikiSidebar width={320} className="h-full" />

        {/* 파일 내용 영역 */}
        <Card className="flex-1 p-4 overflow-auto">
          <h2 className="text-lg font-semibold mb-2">
            파일 내용 {selectedFile && `- ${selectedFile}`}
          </h2>
          
          {selectedFile ? (
            <div className="space-y-4">
              <textarea
                value={content}
                onChange={() => {
                  // setContent는 Context에서 가져와야 함 (향후 구현)
                }}
                className="w-full h-64 p-2 border rounded"
                placeholder="파일 내용이 여기에 표시됩니다..."
                readOnly
              />
              
              <div className="flex gap-2">
                <Button onClick={testNotification}>
                  알림 테스트
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-gray-500">파일을 선택해주세요.</p>
          )}
        </Card>
      </div>

      {/* 상태 정보 */}
      <Card className="p-4 mt-4">
        <h2 className="text-lg font-semibold mb-2">상태 정보</h2>
        <div className="grid grid-cols-3 gap-4 text-sm">
          <div>
            <strong>파일 수:</strong> {files.length}
          </div>
          <div>
            <strong>선택된 파일:</strong> {selectedFile || '없음'}
          </div>
          <div>
            <strong>로딩 상태:</strong> {isLoading ? '로딩 중' : '완료'}
          </div>
        </div>
      </Card>
    </div>
  );
};

// 메인 테스트 페이지 컴포넌트
const WikiContextTestPage: React.FC = () => {
  return (
    <NotificationProvider>
      <WikiProvider>
        <WikiContextTest />
        <NotificationContainer />
      </WikiProvider>
    </NotificationProvider>
  );
};

export default WikiContextTestPage;