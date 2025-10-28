'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useWikiContext } from '@/contexts/WikiContext';
import { logger } from '@/utils/errorUtils';
import { isMarkdownFile } from '@/utils/fileUtils';

interface WikiEditorProps {
  className?: string;
}

const WikiEditor: React.FC<WikiEditorProps> = ({ className = '' }) => {
  const {
    selectedFile,
    content,
    isEditing,
    setIsEditing,
    saveFile: contextSaveFile,
    showNotification
  } = useWikiContext();

  // 로컬 상태
  const [localContent, setLocalContent] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const autosaveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // 파일 내용이 변경될 때 로컬 상태 동기화
  useEffect(() => {
    setLocalContent(content);
    setHasUnsavedChanges(false);
    
    // 편집 모드에서 파일이 변경되면 편집 모드 해제
    if (isEditing) {
      setIsEditing(false);
    }
  }, [content, isEditing, setIsEditing]);

  // 선택된 파일이 변경될 때 편집 모드 해제
  useEffect(() => {
    if (selectedFile) {
      setIsEditing(false);
      setHasUnsavedChanges(false);
    }
  }, [selectedFile, setIsEditing]);

  // 파일 저장 함수
  const saveFile = useCallback(async (contentToSave?: string) => {
    if (!selectedFile) {
      showNotification('저장 실패: 선택된 파일이 없습니다', 'error');
      return;
    }
    
    const saveContent = contentToSave || localContent;
    setIsSaving(true);
    
    try {
      await contextSaveFile(selectedFile, saveContent);
      
      // 로컬 상태 업데이트
      setHasUnsavedChanges(false);
      
      logger.info('파일 저장 성공', { selectedFile });
    } catch (error) {
      logger.error('파일 저장 중 오류', error);
      // Context에서 이미 에러 알림을 표시하므로 여기서는 로그만
    } finally {
      setIsSaving(false);
    }
  }, [selectedFile, localContent, contextSaveFile, showNotification]);

  // 자동 저장 함수
  const scheduleAutosave = useCallback(() => {
    if (autosaveTimeoutRef.current) {
      clearTimeout(autosaveTimeoutRef.current);
    }

    autosaveTimeoutRef.current = setTimeout(() => {
      if (hasUnsavedChanges && selectedFile && isEditing) {
        logger.info('자동 저장 실행', { selectedFile });
        saveFile();
      }
    }, 2000); // 2초 후 자동 저장
  }, [hasUnsavedChanges, selectedFile, isEditing, saveFile]);

  // 내용 변경 핸들러
  const handleContentChange = useCallback((newContent: string) => {
    setLocalContent(newContent);
    
    // 변경사항이 있는지 확인
    const hasChanges = newContent !== content;
    setHasUnsavedChanges(hasChanges);
    
    // 자동 저장 스케줄링
    if (hasChanges) {
      scheduleAutosave();
    }
  }, [content, scheduleAutosave]);

  // 편집 모드 토글
  const toggleEditMode = useCallback(() => {
    if (isEditing && hasUnsavedChanges) {
      // 저장하지 않은 변경사항이 있으면 확인
      if (confirm('저장하지 않은 변경사항이 있습니다. 정말로 편집을 취소하시겠습니까?')) {
        setLocalContent(content); // 원래 내용으로 되돌리기
        setHasUnsavedChanges(false);
        setIsEditing(false);
      }
    } else {
      setIsEditing(!isEditing);
      
      // 편집 모드로 전환 시 textarea에 포커스
      if (!isEditing) {
        setTimeout(() => {
          textareaRef.current?.focus();
        }, 100);
      }
    }
  }, [isEditing, hasUnsavedChanges, content, setIsEditing]);

  // 키보드 단축키 처리
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey) {
      if (e.key === 's') {
        e.preventDefault();
        if (hasUnsavedChanges) {
          saveFile();
        }
      } else if (e.key === 'e') {
        e.preventDefault();
        toggleEditMode();
      }
    }
  }, [hasUnsavedChanges, saveFile, toggleEditMode]);

  // 컴포넌트 언마운트 시 타이머 정리
  useEffect(() => {
    return () => {
      if (autosaveTimeoutRef.current) {
        clearTimeout(autosaveTimeoutRef.current);
      }
    };
  }, []);

  // 브라우저 종료 시 경고
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = '저장하지 않은 변경사항이 있습니다.';
        return '저장하지 않은 변경사항이 있습니다.';
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [hasUnsavedChanges]);

  if (!selectedFile) {
    return (
      <Card className={`p-6 flex items-center justify-center text-gray-500 ${className}`}>
        <div className="text-center">
          <p className="text-lg mb-2">파일을 선택해주세요</p>
          <p className="text-sm">왼쪽 사이드바에서 파일을 클릭하여 내용을 확인하고 편집할 수 있습니다.</p>
        </div>
      </Card>
    );
  }

  return (
    <div className={`flex flex-col h-full ${className}`} onKeyDown={handleKeyDown}>
      {/* 에디터 헤더 */}
      <div className="flex items-center justify-between p-4 border-b bg-gray-50">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-semibold truncate">
            {selectedFile.split('/').pop()}
          </h2>
          {hasUnsavedChanges && (
            <span className="text-xs bg-orange-100 text-orange-600 px-2 py-1 rounded">
              수정됨
            </span>
          )}
          {isSaving && (
            <span className="text-xs bg-blue-100 text-blue-600 px-2 py-1 rounded">
              저장 중...
            </span>
          )}
        </div>
        
        <div className="flex items-center gap-2">
          <Button
            onClick={toggleEditMode}
            variant={isEditing ? "default" : "outline"}
            disabled={isSaving}
          >
            {isEditing ? '미리보기' : '편집'}
          </Button>
          
          {isEditing && hasUnsavedChanges && (
            <Button
              onClick={() => saveFile()}
              disabled={isSaving}
              className="bg-green-600 hover:bg-green-700"
            >
              {isSaving ? '저장 중...' : '저장 (Ctrl+S)'}
            </Button>
          )}
        </div>
      </div>

      {/* 에디터 본문 */}
      <div className="flex-1 overflow-hidden">
        {isEditing ? (
          <div className="h-full">
            <textarea
              ref={textareaRef}
              value={localContent}
              onChange={(e) => handleContentChange(e.target.value)}
              className="w-full h-full p-4 border-none outline-none resize-none font-mono text-sm"
              placeholder="내용을 입력하세요..."
              spellCheck={false}
            />
          </div>
        ) : (
          <div className="h-full overflow-auto">
            {isMarkdownFile(selectedFile) ? (
              <div className="prose prose-sm max-w-none p-4">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {localContent || content}
                </ReactMarkdown>
              </div>
            ) : (
              <pre className="p-4 text-sm font-mono whitespace-pre-wrap">
                {localContent || content}
              </pre>
            )}
          </div>
        )}
      </div>

      {/* 에디터 푸터 */}
      {isEditing && (
        <div className="p-2 border-t bg-gray-50 text-xs text-gray-500 flex justify-between">
          <div>
            라인: {localContent.split('\n').length} | 
            문자: {localContent.length}
          </div>
          <div>
            Ctrl+S: 저장 | Ctrl+E: 편집 모드 토글
          </div>
        </div>
      )}
    </div>
  );
};

export default WikiEditor;