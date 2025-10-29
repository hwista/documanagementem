'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import MarkdownToolbar from '@/components/MarkdownToolbar';
import LinkModal from '@/components/LinkModal';
import ImageModal from '@/components/ImageModal';
import { useWikiContext } from '@/contexts/WikiContext';
import { logger } from '@/utils/errorUtils';
import { isMarkdownFile } from '@/utils/fileUtils';
import { WikiEditorProps } from '@/types/components';

const WikiEditor: React.FC<WikiEditorProps> = ({ className = '' }) => {
  const {
    selectedFile,
    content,
    isEditing,
    setIsEditing,
    saveFile: contextSaveFile,
    saveFileKeepEditing: contextSaveFileKeepEditing,
    showNotification,
    fileMetadata,
    refreshFileMetadata
  } = useWikiContext();

  // 로컬 상태
  const [localContent, setLocalContent] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [autoSaveEnabled, setAutoSaveEnabled] = useState(false); // 자동 저장 토글 상태
  const [showPreviewModal, setShowPreviewModal] = useState(false); // 미리보기 모달 상태
  const [lastSaveTime, setLastSaveTime] = useState<Date | null>(null); // 마지막 저장 시간
  const [autoSaveCountdown, setAutoSaveCountdown] = useState(0); // 자동 저장 카운트다운
  
  // 모달 상태
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [showImageModal, setShowImageModal] = useState(false);
  
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const autosaveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const countdownIntervalRef = useRef<NodeJS.Timeout | null>(null);
  
  // 자동저장을 위한 최신 상태 ref
  const autoSaveEnabledRef = useRef(autoSaveEnabled);
  const hasUnsavedChangesRef = useRef(hasUnsavedChanges);
  const selectedFileRef = useRef(selectedFile);
  const isEditingRef = useRef(isEditing);
  const localContentRef = useRef(localContent);
  
  // ref 업데이트
  useEffect(() => {
    autoSaveEnabledRef.current = autoSaveEnabled;
  }, [autoSaveEnabled]);
  
  useEffect(() => {
    hasUnsavedChangesRef.current = hasUnsavedChanges;
  }, [hasUnsavedChanges]);
  
  useEffect(() => {
    selectedFileRef.current = selectedFile;
  }, [selectedFile]);
  
  useEffect(() => {
    isEditingRef.current = isEditing;
  }, [isEditing]);
  
  useEffect(() => {
    localContentRef.current = localContent;
  }, [localContent]);

  // 상태 변화 로깅
  useEffect(() => {
    console.log('📊 WikiEditor 상태 변화:', { 
      isEditing, 
      selectedFile, 
      hasContent: !!content,
      setIsEditingType: typeof setIsEditing 
    });
  }, [isEditing, selectedFile, content, setIsEditing]);

  // 파일 내용이 변경될 때 로컬 상태 동기화
  useEffect(() => {
    setLocalContent(content);
    setHasUnsavedChanges(false);
    
    console.log('📄 파일 로드:', { 
      selectedFile, 
      contentLength: content.length,
      fileMetadata: fileMetadata
    });
    
    // 파일이 로드될 때 마지막 저장 시간을 파일의 수정 시간으로 설정
    if (selectedFile && fileMetadata.modifiedAt) {
      console.log('⏰ 마지막 저장 시간 설정:', fileMetadata.modifiedAt);
      setLastSaveTime(fileMetadata.modifiedAt);
    }
  }, [content, selectedFile, fileMetadata]);

  // 선택된 파일이 변경될 때 편집 모드 해제
  useEffect(() => {
    if (selectedFile) {
      setIsEditing(false);
      setHasUnsavedChanges(false);
    }
  }, [selectedFile, setIsEditing]);

  // 파일 저장 함수 (편집 모드 종료)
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
      setLastSaveTime(new Date()); // 마지막 저장 시간 업데이트
      
      // 편집 모드 종료
      setIsEditing(false);
      
      logger.info('파일 저장 성공 (편집 모드 종료)', { selectedFile });
      showNotification('저장 완료', 'success');
    } catch (error) {
      logger.error('파일 저장 중 오류', error);
      // Context에서 이미 에러 알림을 표시하므로 여기서는 로그만
    } finally {
      setIsSaving(false);
    }
  }, [selectedFile, localContent, contextSaveFile, showNotification, setIsEditing]);

  // 자동 저장 함수 (30초 간격, 편집 모드 유지, 카운트다운 포함)
  const scheduleAutosave = useCallback(() => {
    // 기존 타이머 정리
    if (autosaveTimeoutRef.current) {
      clearTimeout(autosaveTimeoutRef.current);
    }
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
    }

    // 자동저장이 비활성화된 경우 리턴
    if (!autoSaveEnabledRef.current) {
      setAutoSaveCountdown(0);
      return;
    }

    // 카운트다운 시작
    setAutoSaveCountdown(30);
    
    // 1초마다 카운트다운 업데이트
    countdownIntervalRef.current = setInterval(() => {
      setAutoSaveCountdown(prev => {
        if (prev <= 1) {
          clearInterval(countdownIntervalRef.current!);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    // 30초 후 자동 저장 실행
    autosaveTimeoutRef.current = setTimeout(async () => {
      setAutoSaveCountdown(0);
      
      // 최신 상태를 ref에서 확인 (디버깅 로그 추가)
      const currentStates = {
        hasUnsavedChanges: hasUnsavedChangesRef.current,
        selectedFile: selectedFileRef.current,
        isEditing: isEditingRef.current,
        autoSaveEnabled: autoSaveEnabledRef.current
      };
      
      console.log('🤖 자동저장 타이머 실행 - 현재 상태:', currentStates);
      
      const shouldSave = hasUnsavedChangesRef.current && 
                        selectedFileRef.current && 
                        isEditingRef.current;
      
      console.log('🤖 자동저장 실행 여부:', shouldSave);
      
      if (shouldSave) {
        try {
          console.log('🤖 자동 저장 시작', { file: selectedFileRef.current });
          logger.info('자동 저장 실행', { file: selectedFileRef.current });
          
          await contextSaveFileKeepEditing(selectedFileRef.current!, localContentRef.current);
          
          // 상태 업데이트
          setHasUnsavedChanges(false);
          setLastSaveTime(new Date());
          
          // 파일 메타데이터 새로고침
          await refreshFileMetadata(selectedFileRef.current!);
          
          showNotification('자동 저장 완료', 'success');
          
          console.log('🤖 자동 저장 성공', { file: selectedFileRef.current });
          logger.info('자동 저장 성공', { file: selectedFileRef.current });
        } catch (error) {
          console.error('🤖 자동 저장 실패:', error);
          logger.error('자동 저장 중 오류', error);
          showNotification('자동 저장 실패', 'error');
        }
      } else {
        console.log('🤖 자동저장 조건 불충족 - 저장하지 않음');
      }
      
      // 자동저장이 여전히 활성화된 상태라면 다음 사이클 시작
      setTimeout(() => {
        if (autoSaveEnabledRef.current) {
          scheduleAutosave();
        }
      }, 100);
    }, 30000);
  }, [contextSaveFileKeepEditing, showNotification, refreshFileMetadata]);

  // 임시 저장 함수 (편집 모드 유지)
  const tempSave = useCallback(async () => {
    if (!selectedFile) {
      showNotification('저장 실패: 선택된 파일이 없습니다', 'error');
      return;
    }
    
    setIsSaving(true);
    
    try {
      await contextSaveFileKeepEditing(selectedFile, localContent);
      setHasUnsavedChanges(false);
      setLastSaveTime(new Date()); // 마지막 저장 시간 업데이트
      
      // 파일 메타데이터 새로고침
      await refreshFileMetadata(selectedFile);
      
      showNotification('임시 저장 완료 (편집 계속)', 'success');
      logger.info('임시 저장 성공 (편집 모드 유지)', { selectedFile });
      // 편집 모드는 유지됨 - setIsEditing(false) 호출하지 않음
    } catch (error) {
      logger.error('임시 저장 중 오류', error);
      showNotification('임시 저장 실패', 'error');
    } finally {
      setIsSaving(false);
    }
  }, [selectedFile, localContent, contextSaveFileKeepEditing, showNotification, refreshFileMetadata]);

  // 내용 변경 핸들러
  const handleContentChange = useCallback((newContent: string) => {
    setLocalContent(newContent);
    
    // 변경사항이 있는지 확인
    const hasChanges = newContent !== content;
    setHasUnsavedChanges(hasChanges);
    
    console.log('📝 내용 변경:', { 
      hasChanges, 
      autoSaveEnabled, 
      originalLength: content.length, 
      newLength: newContent.length 
    });
    
    // 변경사항이 있고 자동 저장이 활성화된 경우 스케줄링 재시작
    if (hasChanges && autoSaveEnabled) {
      console.log('📝 자동저장 스케줄링 재시작 (내용 변경으로 인해)');
      scheduleAutosave();
    }
  }, [content, autoSaveEnabled, scheduleAutosave]);

  // 링크 삽입 핸들러
  const handleInsertLink = useCallback(() => {
    setShowLinkModal(true);
  }, []);

  // 이미지 삽입 핸들러  
  const handleInsertImage = useCallback(() => {
    setShowImageModal(true);
  }, []);

  // 링크 삽입 완료 핸들러
  const handleLinkInsert = useCallback((text: string, url: string) => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const beforeText = localContent.substring(0, start);
    const afterText = localContent.substring(end);
    
    const linkMarkdown = `[${text}](${url})`;
    const newContent = beforeText + linkMarkdown + afterText;
    
    handleContentChange(newContent);
    
    // 커서 위치 조정
    setTimeout(() => {
      const newPosition = start + linkMarkdown.length;
      textarea.setSelectionRange(newPosition, newPosition);
      textarea.focus();
    }, 0);
  }, [localContent, handleContentChange]);

  // 이미지 삽입 완료 핸들러
  const handleImageInsert = useCallback((alt: string, url: string) => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const beforeText = localContent.substring(0, start);
    const afterText = localContent.substring(end);
    
    const imageMarkdown = `![${alt}](${url})`;
    const newContent = beforeText + imageMarkdown + afterText;
    
    handleContentChange(newContent);
    
    // 커서 위치 조정
    setTimeout(() => {
      const newPosition = start + imageMarkdown.length;
      textarea.setSelectionRange(newPosition, newPosition);
      textarea.focus();
    }, 0);
  }, [localContent, handleContentChange]);

  // 자동저장 토글 변경 시 즉시 카운트다운 시작
  useEffect(() => {
    console.log('🔄 자동저장 토글 변경:', { autoSaveEnabled });
    
    if (autoSaveEnabled) {
      // 자동저장이 활성화되면 즉시 새로운 30초 사이클 시작
      console.log('🔄 자동저장 활성화 - 30초 사이클 시작');
      scheduleAutosave();
    } else {
      // 자동저장 비활성화 시 모든 타이머 정리 및 카운트다운 초기화
      console.log('🔄 자동저장 비활성화 - 타이머 정리');
      setAutoSaveCountdown(0);
      if (autosaveTimeoutRef.current) {
        clearTimeout(autosaveTimeoutRef.current);
        autosaveTimeoutRef.current = null;
      }
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
        countdownIntervalRef.current = null;
      }
    }
  }, [autoSaveEnabled, scheduleAutosave]);

  // 편집 모드 토글
  const toggleEditMode = useCallback(() => {
    console.log('🔄 toggleEditMode 호출됨', { isEditing, hasUnsavedChanges });
    
    if (isEditing && hasUnsavedChanges) {
      // 저장하지 않은 변경사항이 있으면 확인
      if (confirm('저장하지 않은 변경사항이 있습니다. 정말로 편집을 취소하시겠습니까?')) {
        console.log('📝 편집 취소 확인됨');
        setLocalContent(content); // 원래 내용으로 되돌리기
        setHasUnsavedChanges(false);
        setIsEditing(false);
      }
    } else {
      console.log('🔄 편집 모드 토글:', !isEditing);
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
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
      }
    };
  }, []);

  // 컴포넌트 언마운트 시 타이머 정리
  useEffect(() => {
    return () => {
      if (autosaveTimeoutRef.current) {
        clearTimeout(autosaveTimeoutRef.current);
      }
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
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
      {/* WikiSidebar 헤더 높이와 동일한 빈 공간 확보 */}
      <div className="h-[53px]"></div> {/* WikiSidebar 헤더 영역과 동일한 높이 */}
      
      {/* 에디터 헤더 - TreeComponent 시작 지점과 동일한 위치 */}
      <div className="px-3 py-2 border-b border-gray-200">
        <div className="flex items-center justify-between">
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
          
          <div className="flex items-center gap-1">
            {/* 편집 모드일 때만 표시되는 버튼들 */}
            {isEditing && (
              <>
                {/* 1. 미리보기 버튼 */}
                <Button
                  onClick={() => setShowPreviewModal(true)}
                  variant="outline"
                  className="w-28 h-9 text-sm whitespace-nowrap"
                  title="편집 모드를 유지하며 현재 내용 미리보기"
                >
                  👁️ 미리보기
                </Button>
                
                {/* 2. 임시저장 버튼 */}
                <Button
                  onClick={tempSave}
                  disabled={isSaving}
                  variant="outline"
                  className="w-28 h-9 text-sm whitespace-nowrap"
                  title="편집 모드를 유지하며 현재 상태 저장"
                >
                  💾 임시저장
                </Button>
                
                {/* 3. 저장 버튼 */}
                <Button
                  onClick={() => saveFile()}
                  disabled={isSaving}
                  className="bg-green-600 hover:bg-green-700 w-28 h-9 text-sm whitespace-nowrap"
                  title="파일 저장 후 편집 모드 종료"
                >
                  {isSaving ? '저장중...' : '✅ 저장'}
                </Button>
                
                {/* 4. 편집취소 버튼 (가장 오른쪽) */}
                <Button
                  onClick={() => {
                    if (hasUnsavedChanges) {
                      if (confirm('저장하지 않은 변경사항이 있습니다. 정말로 편집을 취소하시겠습니까?')) {
                        setLocalContent(content);
                        setHasUnsavedChanges(false);
                        setIsEditing(false);
                      }
                    } else {
                      setIsEditing(false);
                    }
                  }}
                  variant="outline"
                  className="w-28 h-9 text-sm border-red-300 text-red-600 hover:bg-red-50 whitespace-nowrap"
                  title="편집 취소하고 읽기 모드로 전환"
                >
                  ❌ 편집취소
                </Button>
              </>
            )}
            
            {/* 편집/편집취소 버튼 - 읽기 모드일 때만 표시 */}
            {!isEditing && (
              <Button
                onClick={() => {
                  console.log('✏️ 편집 버튼 클릭됨');
                  toggleEditMode();
                }}
                variant="outline"
                disabled={isSaving}
                className="w-28 h-9 text-sm whitespace-nowrap"
                title="편집 모드 시작"
              >
                ✏️ 편집
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* 에디터 본문 */}
      <div className="flex-1 overflow-hidden flex flex-col">
        {isEditing ? (
          <div className="h-full flex flex-col">
            {/* 마크다운 툴바 */}
            <MarkdownToolbar
              textareaRef={textareaRef}
              onContentChange={handleContentChange}
              onInsertLink={handleInsertLink}
              onInsertImage={handleInsertImage}
            />
            
            {/* 텍스트 에디터 */}
            <textarea
              ref={textareaRef}
              value={localContent}
              onChange={(e) => handleContentChange(e.target.value)}
              className="flex-1 w-full p-4 border-none outline-none resize-none font-mono text-sm"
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

      {/* 스테이터스바 - 읽기 모드와 편집 모드 공통 */}
      {selectedFile && (
        <div className="p-2 border-t bg-gray-50 text-xs text-gray-500">
          <div className="flex justify-between items-center">
            {/* 왼쪽: 기본 파일 정보 (공통) */}
            <div className="flex items-center gap-3">
              <span className="font-medium">라인: {localContent.split('\n').length}</span>
              <span className="text-gray-400">•</span>
              <span className="font-medium">문자: {localContent.length}</span>
              
              {fileMetadata.createdAt && (
                <>
                  <span className="text-gray-400">•</span>
                  <span>생성: {fileMetadata.createdAt.toLocaleDateString()} {fileMetadata.createdAt.toLocaleTimeString()}</span>
                </>
              )}
              
              {lastSaveTime && (
                <>
                  <span className="text-gray-400">•</span>
                  <span>마지막 저장: {lastSaveTime.toLocaleDateString()} {lastSaveTime.toLocaleTimeString()}</span>
                </>
              )}
            </div>
            
            {/* 편집 모드일 때만 추가 정보 표시 */}
            {isEditing && (
              <>
                {/* 구분선 */}
                <div className="mx-4 h-4 w-px bg-gray-300"></div>
                
                {/* 자동저장 섹션 */}
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    <label className="text-xs">자동저장(30초)</label>
                    <button
                      onClick={() => setAutoSaveEnabled(!autoSaveEnabled)}
                      className={`relative inline-flex h-4 w-8 items-center rounded-full transition-colors ${
                        autoSaveEnabled ? 'bg-blue-600' : 'bg-gray-300'
                      }`}
                      title={autoSaveEnabled ? '자동 저장 비활성화' : '자동 저장 활성화 (30초 간격)'}
                    >
                      <span
                        className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                          autoSaveEnabled ? 'translate-x-4' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>
                  
                  {/* 자동저장 상태 */}
                  {autoSaveEnabled && autoSaveCountdown > 0 && (
                    <>
                      <span className="text-gray-400">•</span>
                      <span className="text-blue-600 font-medium">
                        {autoSaveCountdown}초 후 자동저장
                      </span>
                    </>
                  )}
                  
                  {autoSaveEnabled && autoSaveCountdown === 0 && hasUnsavedChanges && (
                    <>
                      <span className="text-gray-400">•</span>
                      <span className="text-green-600">
                        자동저장 대기중
                      </span>
                    </>
                  )}
                </div>
                
                {/* 구분선 */}
                <div className="flex-1 mx-4">
                  <div className="h-px bg-gray-300"></div>
                </div>
                
                {/* 오른쪽: 키보드 단축키 안내 (편집 모드만) */}
                <div className="text-gray-600 font-medium">
                  Ctrl+S: 저장 | Ctrl+E: 편집 모드 토글
                </div>
              </>
            )}
            
            {/* 읽기 모드일 때 오른쪽 여백 */}
            {!isEditing && <div></div>}
          </div>
        </div>
      )}

      {/* 미리보기 모달 */}
      {showPreviewModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" onClick={() => setShowPreviewModal(false)}>
          <div className="bg-white rounded-lg shadow-xl w-[1200px] h-[70vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            {/* 헤더 */}
            <div className="flex items-center justify-between p-4 border-b flex-shrink-0">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                👁️ 미리보기 - {selectedFile?.split('/').pop()}
              </h2>
              <button
                onClick={() => setShowPreviewModal(false)}
                className="text-gray-400 hover:text-gray-600 text-xl"
              >
                ✕
              </button>
            </div>
            
            {/* 내용 */}
            <div className="flex-1 overflow-auto p-6">
              {isMarkdownFile(selectedFile || '') ? (
                <div className="prose prose-sm max-w-none">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {localContent}
                  </ReactMarkdown>
                </div>
              ) : (
                <pre className="text-sm font-mono whitespace-pre-wrap">
                  {localContent}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}
      
      {/* 링크 삽입 모달 */}
      <LinkModal
        isOpen={showLinkModal}
        onClose={() => setShowLinkModal(false)}
        onInsert={handleLinkInsert}
      />
      
      {/* 이미지 삽입 모달 */}
      <ImageModal
        isOpen={showImageModal}
        onClose={() => setShowImageModal(false)}
        onInsert={handleImageInsert}
      />
    </div>
  );
};

export default WikiEditor;